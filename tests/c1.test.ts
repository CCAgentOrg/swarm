import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { createTestDb } from "../src/db/client";
import { entries, findings, submissions, tasks } from "../src/db/schema";
import { claimNext, submitTask } from "../src/core/desk";
import { ensureProjects } from "../src/core/projects";
import { c1Module, computeBankScores } from "../src/projects/c1";
import { mkAgent, hdfcPayload, HDFC_CITATION } from "./helpers";

describe("C1: seeder + bank score", () => {
  it("seeds banks, populate tasks and legacy verification backlog (idempotent)", async () => {
    const db = await createTestDb();
    await ensureProjects(db); // module DDL (c1_banks) + projects rows + goal findings
    const goal = await db
      .select()
      .from(findings)
      .where(and(eq(findings.projectId, "card-blocks"), eq(findings.kind, "goal")));
    expect(goal.length).toBe(c1Module.goalFindings.length);
    const r1 = await c1Module.seed(db);
    const r2 = await c1Module.seed(db);

    expect(r1.banks).toBeGreaterThanOrEqual(20);
    expect(r1.tasksCreated).toBeGreaterThan(0);
    expect(r1.submissionsCreated).toBe(5); // hdfc credit+debit, icici credit+debit, sbi atm_cum_debit
    expect(r2.tasksCreated).toBe(0); // idempotent
    expect(r2.submissionsCreated).toBe(0);

    // legacy import spawned 2 verify tasks per fact
    const verifyTasks = await db.select().from(tasks).where(eq(tasks.kind, "verify"));
    expect(verifyTasks.length).toBe(10);
    const pending = await db.select().from(submissions).where(eq(submissions.status, "pending"));
    expect(pending.length).toBe(5);
    expect(pending.every((s) => s.source === "legacy")).toBe(true);
  });

  it("computes the bank card-block score from published entries", async () => {
    const db = await createTestDb();
    await ensureProjects(db);
    await c1Module.seed(db);
    const scoresBefore = await computeBankScores(db);
    const hdfcBefore = scoresBefore.find((s) => s.bankId === "hdfc")!;
    expect(hdfcBefore.published).toBe(0); // legacy data is pending, not published

    // publish a full hdfc credit fact via the quorum
    const fullPayload = hdfcPayload({
      tollFree: "1800-258-3838",
      rmn: "SMS CCBLOCK <last4> to 5676712",
      email: "block@hdfcbank.example",
      website: "https://netbanking.hdfcbank.com/netbanking/",
      app: "HDFC MobileBanking",
    });
    const a1 = await mkAgent(db, "author");
    const a2 = await mkAgent(db, "v1");
    const a3 = await mkAgent(db, "v2");
    // claim the *hdfc credit* task deterministically
    const target = (await db.select().from(tasks).where(eq(tasks.kind, "populate"))).find(
      (t) => (t.payload as { bankId: string; cardType: string }).bankId === "hdfc" &&
             (t.payload as { bankId: string; cardType: string }).cardType === "credit",
    )!;
    // mark leased manually so claimNext lease flow isn't needed for a specific task
    await db.update(tasks).set({ status: "leased", agentId: a1 }).where(eq(tasks.id, target.id));
    await submitTask(db, a1, target.id, {
      payload: fullPayload,
      citations: HDFC_CITATION,
    });
    // lease our submission's verify tasks directly (legacy facts also have
    // verify tasks in the queue — we don't want those for this test)
    const ourSub = (
      await db.select().from(submissions).where(eq(submissions.authorAgentId, a1))
    )[0];
    const verifyTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.dependsOnSubmissionId, ourSub.id));
    expect(verifyTasks.length).toBe(2);
    for (const [i, v] of [a2, a3].entries()) {
      await db
        .update(tasks)
        .set({ status: "leased", agentId: v })
        .where(eq(tasks.id, verifyTasks[i].id));
      await submitTask(db, v, verifyTasks[i].id, {
        verdict: "confirm",
        observed: fullPayload,
      });
    }

    const entry = (await db.select().from(entries)).find((e) => e.factKey === "IN:hdfc:credit");
    expect(entry).toBeDefined();
    const scoresAfter = await computeBankScores(db);
    const hdfcAfter = scoresAfter.find((s) => s.bankId === "hdfc")!;
    // 5 channels × 1 of 2 card types = 5/10
    expect(hdfcAfter.published).toBe(5);
    expect(hdfcAfter.total).toBe(10);
    expect(hdfcAfter.score).toBeCloseTo(0.5);
    expect(hdfcAfter.lastVerifiedAt).not.toBeNull();
  });

  it("upserts the ledger when the same fact is re-published (re-verification)", async () => {
    const db = await createTestDb();
    // one populate task, submitted twice through the full quorum
    const fact = hdfcPayload();
    for (let round = 0; round < 2; round++) {
      const taskId = randomUUID();
      await db.insert(tasks).values({
        id: taskId,
        projectId: "card-blocks",
        kind: "populate",
        payload: { bankId: "hdfc", country: "IN", cardType: "credit" },
      });
      const a1 = await mkAgent(db, `author-${round}`);
      const a2 = await mkAgent(db, `v-${round}-1`);
      const a3 = await mkAgent(db, `v-${round}-2`);
      const t = await claimNext(db, a1);
      await submitTask(db, a1, t!.id, { payload: fact, citations: HDFC_CITATION });
      for (const v of [a2, a3]) {
        const vt = await claimNext(db, v, { kind: "verify" });
        await submitTask(db, v, vt!.id, { verdict: "confirm", observed: fact });
      }
    }
    const all = await db.select().from(entries);
    expect(all.length).toBe(1);
    expect(all[0].factKey).toBe("IN:hdfc:credit");
    expect(all[0].verifiedCount).toBe(4); // 2 + 2 confirms accumulated
  });
});
