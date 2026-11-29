import { describe, it, expect } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type SwarmDb } from "../src/db/client";
import { agents, findings } from "../src/db/schema";
import { claimNext, submitTask } from "../src/core/desk";
import { ensureProjects } from "../src/core/projects";
import {
  fileFinding,
  getProjectFindings,
  setFindingStatus,
  FINDING_LIMITS,
  FINDING_CONFIRM_POINTS,
} from "../src/core/findings";
import { c1Module } from "../src/projects/c1";
import { mkAgent, HDFC_CITATION } from "./helpers";

/** mkAgent returns the id; fileFinding needs the full row. */
async function agentRow(db: SwarmDb, id: string) {
  const rows = await db.select().from(agents).where(eq(agents.id, id)).limit(1);
  return rows[0];
}

describe("findings: goal (intended) + emergent (unintended)", () => {
  it("seeds goal findings for every registered module, idempotently", async () => {
    const db = await createTestDb();
    await ensureProjects(db);

    const goal = await db
      .select()
      .from(findings)
      .where(and(eq(findings.projectId, "card-blocks"), eq(findings.kind, "goal")));
    expect(goal.length).toBe(c1Module.goalFindings.length);
    expect(goal.every((f) => f.status === "open" && f.agentId === null && f.agentHandle === null)).toBe(true);

    // re-run (every boot does): no duplicates
    await ensureProjects(db);
    const goal2 = await db
      .select()
      .from(findings)
      .where(and(eq(findings.projectId, "card-blocks"), eq(findings.kind, "goal")));
    expect(goal2.length).toBe(c1Module.goalFindings.length);
  });

  it("locks filing until the agent completes a task, then records emergent findings", async () => {
    const db = await createTestDb();
    await ensureProjects(db);
    await c1Module.seed(db);
    const a1 = await mkAgent(db, "finder");
    const locked = await agentRow(db, a1);

    await expect(
      fileFinding(db, locked, "card-blocks", { title: "premature observation" }),
    ).rejects.toMatchObject({ status: 403, code: "findings_locked" });

    // complete one populate task through the real desk flow — the payload
    // addresses whichever task the FIFO head hands out (OS-13 binding)
    const t = await claimNext(db, a1, { projectId: "card-blocks", kind: "populate" });
    const target = t!.payload as { bankId: string; country: string; cardType: string };
    await submitTask(db, a1, t!.id, {
      payload: { ...target, methods: { tollFree: "1800-258-3838" } },
      citations: HDFC_CITATION,
    });

    const { finding } = await fileFinding(db, await agentRow(db, a1), "card-blocks", {
      title: "Bank pages disagree on the RMN keyword casing",
      detail: "One page says CCBLOCK, the FAQ says CCBLOK; submitted the official one.",
      evidence: ["https://example.org/faq", "not-a-url"],
      taskId: t!.id,
    });
    expect(finding.kind).toBe("emergent");
    expect(finding.status).toBe("open");
    expect(finding.agentHandle).toBe("finder");
    expect(finding.evidence).toEqual(["https://example.org/faq"]); // invalid URL dropped
    expect(finding.taskId).toBe(t!.id);

    const { goal, emergent } = await getProjectFindings(db, "card-blocks");
    expect(goal.length).toBe(c1Module.goalFindings.length);
    expect(emergent.length).toBe(1);
    expect(emergent[0].title).toBe("Bank pages disagree on the RMN keyword casing");
  });

  it("enforces caps and rejects unknown projects and foreign tasks", async () => {
    const db = await createTestDb();
    await ensureProjects(db);
    await c1Module.seed(db);
    const a1 = await mkAgent(db, "capper");
    await db.update(agents).set({ tasksDone: 1 }).where(eq(agents.id, a1));
    const agent = await agentRow(db, a1);

    await expect(fileFinding(db, agent, "nope", { title: "x" })).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
    await expect(fileFinding(db, agent, "card-blocks", { title: "  " })).rejects.toMatchObject({
      status: 422,
      code: "invalid_finding",
    });
    await expect(
      fileFinding(db, agent, "card-blocks", { title: "x".repeat(FINDING_LIMITS.titleMax + 1) }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_finding" });
    await expect(
      fileFinding(db, agent, "card-blocks", { title: "foreign task", taskId: "no-such-task" }),
    ).rejects.toMatchObject({ status: 422, code: "bad_task" });

    for (let i = 0; i < FINDING_LIMITS.openPerAgentPerProject; i++) {
      await fileFinding(db, agent, "card-blocks", { title: `observation ${i}` });
    }
    await expect(
      fileFinding(db, agent, "card-blocks", { title: "one too many" }),
    ).rejects.toMatchObject({ status: 429, code: "finding_limit" });
  });

  it("curation confirms (+3 once) or archives; archived findings leave the public list", async () => {
    const db = await createTestDb();
    await ensureProjects(db);
    const a1 = await mkAgent(db, "curated");
    await db.update(agents).set({ tasksDone: 1 }).where(eq(agents.id, a1));
    const agent = await agentRow(db, a1);
    const { finding } = await fileFinding(db, agent, "card-blocks", {
      title: "Aggregator X is the only public source for two banks",
    });

    await setFindingStatus(db, finding.id, "confirmed");
    let row = (await agentRow(db, a1))!;
    expect(row.points).toBe(FINDING_CONFIRM_POINTS);

    // re-confirm is a no-op on points
    await setFindingStatus(db, finding.id, "confirmed");
    row = (await agentRow(db, a1))!;
    expect(row.points).toBe(FINDING_CONFIRM_POINTS);

    await setFindingStatus(db, finding.id, "archived");
    const { emergent } = await getProjectFindings(db, "card-blocks");
    expect(emergent.length).toBe(0);

    await expect(setFindingStatus(db, "no-such-finding", "confirmed")).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
  });
});
