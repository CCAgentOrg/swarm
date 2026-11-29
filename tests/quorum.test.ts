import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { createTestDb } from "../src/db/client";
import { agents, entries, submissions, tasks, verifications } from "../src/db/schema";
import { claimNext, submitTask } from "../src/core/desk";
import { humanSubmit } from "../src/core/humans";
import { mkAgent, hdfcPayload, HDFC_CITATION } from "./helpers";

/** Seed one populate task and drive it to submitted state via an agent. */
async function submittedFact(db: Awaited<ReturnType<typeof createTestDb>>, payload = hdfcPayload()) {
  const a1 = await mkAgent(db, "author");
  const taskId = randomUUID();
  await db.insert(tasks).values({
    id: taskId,
    projectId: "card-blocks",
    kind: "populate",
    payload: { bankId: payload.bankId, country: "IN", cardType: payload.cardType },
  });
  const t = await claimNext(db, a1, { projectId: "card-blocks" });
  await submitTask(db, a1, t!.id, { payload, citations: HDFC_CITATION });
  return { a1, taskId };
}

describe("quorum: publish path", () => {
  it("publishes a fact after 2 independent confirms and settles points", async () => {
    const db = await createTestDb();
    await submittedFact(db);
    const a2 = await mkAgent(db, "verifier-one");
    const a3 = await mkAgent(db, "verifier-two");

    const sub = (
      await db.select().from(submissions).where(eq(submissions.status, "pending"))
    )[0];
    expect(sub.source).toBe("agent");

    // first confirm: quorum not yet reached
    const vt1 = await claimNext(db, a2, { kind: "verify" });
    expect(vt1!.payload).toMatchObject({ submissionId: sub.id });
    const r1 = await submitTask(db, a2, vt1!.id, {
      verdict: "confirm",
      observed: hdfcPayload(),
    });
    expect(r1.published).toBeFalsy();
    expect((await db.select().from(entries)).length).toBe(0);

    // second confirm: publishes
    const vt2 = await claimNext(db, a3, { kind: "verify" });
    const r2 = await submitTask(db, a3, vt2!.id, {
      verdict: "confirm",
      observed: hdfcPayload(),
    });
    expect(r2.published).toBe(true);

    const entry = (await db.select().from(entries))[0];
    expect(entry.factKey).toBe("IN:hdfc:credit");
    expect(entry.verifiedCount).toBe(2);
    expect(entry.citations).toEqual(HDFC_CITATION);

    const subAfter = (await db.select().from(submissions))[0];
    expect(subAfter.status).toBe("verified");

    const points = Object.fromEntries(
      (await db.select().from(agents)).map((a) => [a.handle, a.points]),
    );
    expect(points.author).toBe(10);
    expect(points["verifier-one"]).toBe(5);
    expect(points["verifier-two"]).toBe(5);
  });

  it("rejects a self-verify attempt (distinctness rule)", async () => {
    const db = await createTestDb();
    const { a1 } = await submittedFact(db);
    const vt = await claimNext(db, a1, { kind: "verify" });
    await expect(
      submitTask(db, a1, vt!.id, { verdict: "confirm", observed: hdfcPayload() }),
    ).rejects.toMatchObject({ status: 409, code: "self_verify" });
  });

  it("enforces pairwise-distinct verifiers: no agent casts both confirms (OS-01)", async () => {
    const db = await createTestDb();
    await submittedFact(db);
    const a2 = await mkAgent(db, "verifier-one");
    const sub = (await db.select().from(submissions).where(eq(submissions.status, "pending")))[0];

    // one agent can no longer hold both sibling verify tasks
    const vt1 = await claimNext(db, a2, { kind: "verify" });
    expect(vt1).toBeTruthy();
    expect(await claimNext(db, a2, { kind: "verify" })).toBeNull();

    // after verifying once, the sibling stays out of reach
    await submitTask(db, a2, vt1!.id, { verdict: "confirm", observed: hdfcPayload() });
    expect(await claimNext(db, a2, { kind: "verify" })).toBeNull();

    // a stale lease that slips past the claim filter still cannot double-confirm
    const stale = randomUUID();
    await db.insert(tasks).values({
      id: stale,
      projectId: "card-blocks",
      kind: "verify",
      payload: { submissionId: sub.id },
      dependsOnSubmissionId: sub.id,
      status: "leased",
      agentId: a2,
      leaseExpiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      submitTask(db, a2, stale, { verdict: "confirm", observed: hdfcPayload() }),
    ).rejects.toMatchObject({ status: 409, code: "duplicate_verify" });

    // a distinct agent completes the quorum; points settle exactly once each
    const a3 = await mkAgent(db, "verifier-two");
    const vt3 = await claimNext(db, a3, { kind: "verify" });
    const r = await submitTask(db, a3, vt3!.id, { verdict: "confirm", observed: hdfcPayload() });
    expect(r.published).toBe(true);
    const points = Object.fromEntries(
      (await db.select().from(agents)).map((a) => [a.handle, a.points]),
    );
    expect(points["verifier-one"]).toBe(5);
    expect(points["verifier-two"]).toBe(5);
    expect(points.author).toBe(10);
  });

  it("backs the distinctness rule with a unique index on (submission, verifier)", async () => {
    const db = await createTestDb();
    await submittedFact(db);
    const a2 = await mkAgent(db, "verifier-one");
    const sub = (await db.select().from(submissions).where(eq(submissions.status, "pending")))[0];
    await db.insert(verifications).values({
      id: randomUUID(),
      submissionId: sub.id,
      verifierAgentId: a2,
      verdict: "confirm",
    });
    await expect(
      db.insert(verifications).values({
        id: randomUUID(),
        submissionId: sub.id,
        verifierAgentId: a2,
        verdict: "reject",
      }),
    ).rejects.toThrow();
  });

  it("coerces a lazy confirm with disagreeing data into a reject (fail closed)", async () => {
    const db = await createTestDb();
    await submittedFact(db);
    const a2 = await mkAgent(db, "lazy-verifier");

    const vt = await claimNext(db, a2, { kind: "verify" });
    await submitTask(db, a2, vt!.id, {
      verdict: "confirm",
      observed: hdfcPayload({ tollFree: "1860-999-9999" }), // disagrees
    });

    const verdict = (await db.select().from(verifications))[0];
    expect(verdict.verdict).toBe("reject");
    expect(verdict.evidence).toContain("methods.tollFree");
    const sub = (await db.select().from(submissions))[0];
    expect(sub.status).toBe("rejected");
    // a fresh populate task respawned for the same fact
    const respawned = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.kind, "populate"), eq(tasks.status, "open")));
    expect(respawned.length).toBe(1);
  });

  it("reject path: any rejection finalizes, respawns, and rewards the correct verifier", async () => {
    const db = await createTestDb();
    await submittedFact(db);
    const a2 = await mkAgent(db, "rejector");

    const vt = await claimNext(db, a2, { kind: "verify" });
    const r = await submitTask(db, a2, vt!.id, {
      verdict: "reject",
      evidence: "bank page lists a different number",
    });
    expect(r.rejected).toBe(true);

    const sub = (await db.select().from(submissions))[0];
    expect(sub.status).toBe("rejected");
    const points = Object.fromEntries(
      (await db.select().from(agents)).map((a) => [a.handle, a.points]),
    );
    expect(points.rejector).toBe(5); // verdict matched the outcome
    expect(points.author).toBe(0); // nothing accepted yet
  });

  it("422s schema-violating payloads and citation-less submissions", async () => {
    const db = await createTestDb();
    const a1 = await mkAgent(db, "author");
    const taskId = randomUUID();
    await db.insert(tasks).values({
      id: taskId,
      projectId: "card-blocks",
      kind: "populate",
      payload: { bankId: "hdfc", country: "IN", cardType: "credit" },
    });
    const t = await claimNext(db, a1);

    await expect(
      submitTask(db, a1, t!.id, { payload: { bankId: "hdfc" }, citations: HDFC_CITATION }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_payload" });

    await expect(
      submitTask(db, a1, t!.id, { payload: hdfcPayload(), citations: [] }),
    ).rejects.toMatchObject({ status: 422, code: "citations_required" });
  });
});

describe("quorum: submission binding and registry (OS-13/OS-14)", () => {
  it("rejects a submission that does not match its task's target (OS-13)", async () => {
    const db = await createTestDb();
    const a1 = await mkAgent(db, "author");
    // task targets SBI atm-cum-debit, payload claims HDFC credit
    await db.insert(tasks).values({
      id: randomUUID(),
      projectId: "card-blocks",
      kind: "populate",
      payload: { bankId: "sbi", country: "IN", cardType: "atm_cum_debit" },
    });
    const t = await claimNext(db, a1, { projectId: "card-blocks" });
    await expect(
      submitTask(db, a1, t!.id, { payload: hdfcPayload(), citations: HDFC_CITATION }),
    ).rejects.toMatchObject({ status: 422, code: "unbound_submission" });
  });

  it("rejects submissions for banks outside the project registry (OS-14)", async () => {
    const db = await createTestDb();
    const a1 = await mkAgent(db, "author");
    await db.insert(tasks).values({
      id: randomUUID(),
      projectId: "card-blocks",
      kind: "populate",
      payload: { bankId: "ghostbank", country: "IN", cardType: "credit" },
    });
    const t = await claimNext(db, a1, { projectId: "card-blocks" });
    await expect(
      submitTask(db, a1, t!.id, {
        payload: {
          bankId: "ghostbank",
          country: "IN",
          cardType: "credit",
          methods: { tollFree: "1800-000-0000" },
        },
        citations: HDFC_CITATION,
      }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_submission" });
  });

  it("applies registry membership to the human path too (OS-14)", async () => {
    const db = await createTestDb();
    const r = await humanSubmit(db, {
      projectId: "card-blocks",
      payload: {
        bankId: "ghostbank",
        country: "IN",
        cardType: "credit",
        methods: { tollFree: "1800-000-0000" },
      },
      citations: HDFC_CITATION,
    });
    expect(r).toMatchObject({ status: 422 });
  });
});

describe("quorum: human submissions", () => {
  it("enters the same pipeline flagged source=human and publishes on quorum", async () => {
    const db = await createTestDb();
    const r = await humanSubmit(db, {
      projectId: "card-blocks",
      payload: hdfcPayload({ email: "block@hdfcbank.example" }),
      citations: HDFC_CITATION,
      name: "Srikanth",
    });
    expect("submissionId" in r && typeof r.submissionId).toBe("string");

    const sub = (await db.select().from(submissions))[0];
    expect(sub.source).toBe("human");
    expect(sub.authorName).toBe("Srikanth");

    const a2 = await mkAgent(db, "v1");
    const a3 = await mkAgent(db, "v2");
    const vt1 = await claimNext(db, a2, { kind: "verify" });
    await submitTask(db, a2, vt1!.id, {
      verdict: "confirm",
      observed: hdfcPayload({ email: "block@hdfcbank.example" }),
    });
    const vt2 = await claimNext(db, a3, { kind: "verify" });
    const r2 = await submitTask(db, a3, vt2!.id, {
      verdict: "confirm",
      observed: hdfcPayload({ email: "block@hdfcbank.example" }),
    });
    expect(r2.published).toBe(true);
    expect((await db.select().from(entries))[0].factKey).toBe("IN:hdfc:credit");
  });

  it("rejects human submissions without citations", async () => {
    const db = await createTestDb();
    await expect(
      humanSubmit(db, { projectId: "card-blocks", payload: hdfcPayload(), citations: [] }),
    ).resolves.toMatchObject({ status: 422 });
  });

  it("respawns a populate task that names the fact when a human submission is rejected (OS-15)", async () => {
    const db = await createTestDb();
    const payload = hdfcPayload({ email: "block@hdfcbank.example" });
    await humanSubmit(db, {
      projectId: "card-blocks",
      payload,
      citations: HDFC_CITATION,
      name: "Srikanth",
    });

    const a2 = await mkAgent(db, "rejector");
    const vt = await claimNext(db, a2, { kind: "verify" });
    await submitTask(db, a2, vt!.id, { verdict: "reject", evidence: "bank page says otherwise" });

    const respawned = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.kind, "populate"), eq(tasks.status, "open")));
    expect(respawned.length).toBe(1);
    expect(respawned[0].payload).toMatchObject({ bankId: "hdfc", country: "IN", cardType: "credit" });
  });
});
