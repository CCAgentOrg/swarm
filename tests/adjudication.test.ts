import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createTestDb } from "../src/db/client";
import { agents, entries, submissions, tasks } from "../src/db/schema";
import { claimNext, submitTask } from "../src/core/desk";
import { adjudicate } from "../src/core/admin";
import { safeTokenEqual } from "../src/lib/secure";
import { mkAgent, hdfcPayload, HDFC_CITATION } from "./helpers";

/** Seed one populate task and drive it to a flagged 1-confirm/1-reject state. */
async function flaggedSplit(db: Awaited<ReturnType<typeof createTestDb>>) {
  const a1 = await mkAgent(db, "author");
  await db.insert(tasks).values({
    id: randomUUID(),
    projectId: "card-blocks",
    kind: "populate",
    payload: { bankId: "hdfc", country: "IN", cardType: "credit" },
  });
  const t = await claimNext(db, a1, { projectId: "card-blocks" });
  await submitTask(db, a1, t!.id, { payload: hdfcPayload(), citations: HDFC_CITATION });

  const a2 = await mkAgent(db, "confirmer");
  const vt1 = await claimNext(db, a2, { kind: "verify" });
  await submitTask(db, a2, vt1!.id, { verdict: "confirm", observed: hdfcPayload() });

  const a3 = await mkAgent(db, "rejector");
  const vt2 = await claimNext(db, a3, { kind: "verify" });
  await submitTask(db, a3, vt2!.id, { verdict: "reject", evidence: "bank page says otherwise" });

  const sub = (await db.select().from(submissions))[0];
  return { sub, a1, a2, a3 };
}

const points = async (db: Awaited<ReturnType<typeof createTestDb>>) =>
  Object.fromEntries((await db.select().from(agents)).map((a) => [a.handle, a.points]));

describe("adjudication: single-shot (OS-07)", () => {
  it("publishes a flagged split once; re-applying cannot mint points or ledger rows again", async () => {
    const db = await createTestDb();
    const { sub } = await flaggedSplit(db);
    expect(sub.status).toBe("rejected");
    expect(sub.needsAdjudication).toBe(true);

    const first = await adjudicate(db, sub.id, "verified");
    expect(first.ok).toBe(true);
    const after = await points(db);
    expect(after.author).toBe(10);
    expect(after.confirmer).toBe(2); // -3 contradict, then +5 on adjudication
    expect(after.rejector).toBe(2); // +5 matching reject, then -3 on adjudication

    const entry = (await db.select().from(entries))[0];
    expect(entry.factKey).toBe("IN:hdfc:credit");
    expect(entry.verifiedCount).toBe(1); // one confirming verification in the split

    // every re-apply is refused and settles nothing
    await expect(adjudicate(db, sub.id, "verified")).resolves.toMatchObject({ ok: false });
    await expect(adjudicate(db, sub.id, "rejected")).resolves.toMatchObject({ ok: false });
    expect(await points(db)).toEqual(after);
    expect((await db.select().from(entries)).length).toBe(1);
    expect((await db.select().from(entries))[0].verifiedCount).toBe(1);
  });

  it("clears the flag exactly once on a rejected verdict; the fact stays unpublished", async () => {
    const db = await createTestDb();
    const { sub } = await flaggedSplit(db);

    expect(await adjudicate(db, sub.id, "rejected")).toMatchObject({ ok: true });
    expect(await adjudicate(db, sub.id, "rejected")).toMatchObject({ ok: false });
    expect(await adjudicate(db, sub.id, "verified")).toMatchObject({ ok: false });

    const after = (await db.select().from(submissions))[0];
    expect(after.status).toBe("rejected");
    expect(after.needsAdjudication).toBe(false);
    expect((await db.select().from(entries)).length).toBe(0);
    expect(await points(db)).toMatchObject({ author: 0 });
  });

  it("refuses submissions that are not flagged at all", async () => {
    const db = await createTestDb();
    const a1 = await mkAgent(db, "author");
    await db.insert(tasks).values({
      id: randomUUID(),
      projectId: "card-blocks",
      kind: "populate",
      payload: { bankId: "hdfc", country: "IN", cardType: "credit" },
    });
    const t = await claimNext(db, a1, { projectId: "card-blocks" });
    await submitTask(db, a1, t!.id, { payload: hdfcPayload(), citations: HDFC_CITATION });

    // clean reject: no confirm, so no adjudication flag
    const a2 = await mkAgent(db, "rejector");
    const vt = await claimNext(db, a2, { kind: "verify" });
    await submitTask(db, a2, vt!.id, { verdict: "reject", evidence: "nope" });
    const sub = (await db.select().from(submissions))[0];
    expect(sub.needsAdjudication).toBe(false);

    await expect(adjudicate(db, sub.id, "verified")).resolves.toMatchObject({ ok: false });
    await expect(adjudicate(db, "no-such-submission", "verified")).resolves.toMatchObject({
      ok: false,
    });
  });
});

describe("safeTokenEqual (OS-07)", () => {
  it("compares tokens in constant time without leaking length", () => {
    expect(safeTokenEqual("abc", "abc")).toBe(true);
    expect(safeTokenEqual("abc", "abd")).toBe(false);
    expect(safeTokenEqual("abc", "abcd")).toBe(false);
    expect(safeTokenEqual("abcd", "abc")).toBe(false);
    expect(safeTokenEqual("", "abc")).toBe(false);
    expect(safeTokenEqual(undefined, "abc")).toBe(false);
    expect(safeTokenEqual("abc", undefined)).toBe(false);
    expect(safeTokenEqual(null, null)).toBe(false);
  });
});
