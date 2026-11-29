import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { createTestDb } from "../src/db/client";
import { tasks } from "../src/db/schema";
import { claimNext, beat, releaseTask, MAX_LEASES_PER_AGENT } from "../src/core/desk";
import { mkAgent } from "./helpers";

async function mkTasks(db: Awaited<ReturnType<typeof createTestDb>>, n: number, projectId = "card-blocks") {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const id = randomUUID();
    ids.push(id);
    await db.insert(tasks).values({
      id,
      projectId,
      kind: "populate",
      payload: { bankId: `bank${i}`, country: "IN", cardType: "debit" },
    });
  }
  return ids;
}

describe("desk: leases", () => {
  it("claims FIFO and marks the task leased", async () => {
    const db = await createTestDb();
    await mkTasks(db, 2);
    const a1 = await mkAgent(db, "alpha");

    const t = await claimNext(db, a1, { projectId: "card-blocks" });
    expect(t).not.toBeNull();
    expect(t!.status).toBe("leased");
    expect(t!.agentId).toBe(a1);
    expect(t!.leaseExpiresAt).not.toBeNull();

    const second = await claimNext(db, a1, { projectId: "card-blocks" });
    expect(second!.id).not.toBe(t!.id);
  });

  it("returns null when nothing is open", async () => {
    const db = await createTestDb();
    const a1 = await mkAgent(db, "alpha");
    expect(await claimNext(db, a1)).toBeNull();
  });

  it("reaps expired leases lazily on the next claim", async () => {
    const db = await createTestDb();
    const [taskId] = await mkTasks(db, 1);
    const a1 = await mkAgent(db, "alpha");
    const a2 = await mkAgent(db, "beta");

    const t = await claimNext(db, a1);
    expect(t!.id).toBe(taskId);

    // age the lease past expiry
    await db.execute(sql`update tasks set lease_expires_at = now() - interval '1 hour'`);

    // same agent can't beat an expired lease
    await expect(beat(db, a1, taskId)).rejects.toMatchObject({ status: 410 });

    // next claim reaps it and hands it to the second agent
    const t2 = await claimNext(db, a2);
    expect(t2!.id).toBe(taskId);
    expect(t2!.agentId).toBe(a2);
    expect(t2!.status).toBe("leased");
  });

  it("replays the same task for the same Idempotency-Key", async () => {
    const db = await createTestDb();
    await mkTasks(db, 2);
    const a1 = await mkAgent(db, "alpha");
    const key = randomUUID();

    const t1 = await claimNext(db, a1, { idempotencyKey: key });
    const t2 = await claimNext(db, a1, { idempotencyKey: key });
    expect(t1!.id).toBe(t2!.id);
  });

  it("rejects an Idempotency-Key already burned by another agent", async () => {
    const db = await createTestDb();
    await mkTasks(db, 3);
    const a1 = await mkAgent(db, "alpha");
    const a2 = await mkAgent(db, "beta");
    const key = randomUUID();

    await claimNext(db, a1, { idempotencyKey: key });
    await expect(claimNext(db, a2, { idempotencyKey: key })).rejects.toMatchObject({
      status: 409,
      code: "idempotency_key_conflict",
    });
  });

  it("enforces the per-agent lease limit with 429", async () => {
    const db = await createTestDb();
    await mkTasks(db, MAX_LEASES_PER_AGENT + 1);
    const a1 = await mkAgent(db, "alpha");

    for (let i = 0; i < MAX_LEASES_PER_AGENT; i++) {
      await claimNext(db, a1);
    }
    await expect(claimNext(db, a1)).rejects.toMatchObject({ status: 429, code: "lease_limit" });
  });

  it("release returns the task to open for others", async () => {
    const db = await createTestDb();
    await mkTasks(db, 1);
    const a1 = await mkAgent(db, "alpha");
    const a2 = await mkAgent(db, "beta");

    const t = await claimNext(db, a1);
    await releaseTask(db, a1, t!.id);
    const t2 = await claimNext(db, a2);
    expect(t2!.id).toBe(t!.id);
  });

  it("another agent cannot beat or release a lease they don't own", async () => {
    const db = await createTestDb();
    await mkTasks(db, 2);
    const a1 = await mkAgent(db, "alpha");
    const a2 = await mkAgent(db, "beta");
    const t = await claimNext(db, a1);
    const other = await claimNext(db, a2); // claims a different task
    expect(other!.id).not.toBe(t!.id);

    await expect(releaseTask(db, a2, t!.id)).rejects.toMatchObject({ status: 410 });
    await expect(beat(db, a2, t!.id)).rejects.toMatchObject({ status: 410 });
    // t is still leased by a1
    const row = await db.select().from(tasks).where(eq(tasks.id, t!.id)).limit(1);
    expect(row[0].agentId).toBe(a1);
    expect(row[0].status).toBe("leased");
  });

  it("respects project and kind filters", async () => {
    const db = await createTestDb();
    await mkTasks(db, 1, "card-blocks");
    const verifyId = randomUUID();
    await db.insert(tasks).values({
      id: verifyId,
      projectId: "card-blocks",
      kind: "verify",
      payload: { submissionId: "x" },
    });
    const a1 = await mkAgent(db, "alpha");

    const v = await claimNext(db, a1, { kind: "verify" });
    expect(v!.id).toBe(verifyId);

    const openVerify = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.status, "open"), eq(tasks.kind, "verify")));
    expect(openVerify.length).toBe(0);
  });

  it("skips verify tasks for submissions the agent holds a sibling lease on (OS-01)", async () => {
    const db = await createTestDb();
    const subId = randomUUID();
    for (const sib of ["vt1", "vt2"]) {
      await db.insert(tasks).values({
        id: sib,
        projectId: "card-blocks",
        kind: "verify",
        payload: { submissionId: subId },
        dependsOnSubmissionId: subId,
      });
    }
    const a1 = await mkAgent(db, "alpha");

    const first = await claimNext(db, a1, { kind: "verify" });
    expect(first!.id).toBe("vt1");
    // sibling of the same submission is out of reach while the first is leased
    expect(await claimNext(db, a1, { kind: "verify" })).toBeNull();

    // after release (no verdict yet) verify tasks are claimable again —
    // the released task requeues at the tail, so FIFO hands out the sibling
    await releaseTask(db, a1, "vt1");
    const again = await claimNext(db, a1, { kind: "verify" });
    expect(again).not.toBeNull();
    expect(again!.id).toBe("vt2");
  });
});
