import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createTestDb } from "../src/db/client";
import { entries, tasks } from "../src/db/schema";
import { claimNext, submitTask } from "../src/core/desk";
import { ensureProjects, registerModule, getModule, type ProjectModule } from "../src/core/projects";
import { mkAgent } from "./helpers";

/**
 * Genericness check: a completely different project (a trivial "collector"
 * project whose fact is just a message string) runs the full pipeline —
 * register schema -> claim -> submit -> 2 verifies -> publish — with ZERO
 * core changes. This is what future projects (fraud crowdsourcing, bank
 * data, feedback analysis) will plug into.
 */
const stub: ProjectModule = {
  slug: "collector-test",
  code: "T9",
  name: "Collector (test)",
  description: "Genericness probe project",
  submissionSchema: {
    type: "object",
    additionalProperties: false,
    required: ["message"],
    properties: { message: { type: "string", minLength: 3 } },
  },
  verifySchema: {
    type: "object",
    additionalProperties: false,
    required: ["message"],
    properties: { message: { type: "string", minLength: 3 } },
  },
  comparators: { message: "normalized" },
  identityKey: (p) => String(p.message).toLowerCase().replace(/\s+/g, " ").trim(),
  citationsRequired: 1,
  goalFindings: [
    {
      title: "Plain message strings can be crowd-collected and peer-verified",
      detail: "The stub project's only intended finding: normalized message facts survive 2-of-2 verification.",
    },
  ],
  ddl: [],
  seed: async (db) => {
    await db.insert(tasks).values({
      id: randomUUID(),
      projectId: "collector-test",
      kind: "populate",
      payload: { topic: "say-something" },
    });
    return { tasksCreated: 1 };
  },
};

describe("genericness: a new project module runs the whole pipeline untouched", () => {
  it("claims, submits, double-verifies and publishes a stub-project fact", async () => {
    registerModule(stub);
    const db = await createTestDb();
    await ensureProjects(db); // upserts the projects row + module DDL
    await stub.seed(db);
    expect(getModule("collector-test")).toBe(stub);

    const a1 = await mkAgent(db, "t-author");
    const a2 = await mkAgent(db, "t-v1");
    const a3 = await mkAgent(db, "t-v2");

    const t = await claimNext(db, a1, { projectId: "collector-test" });
    expect(t!.kind).toBe("populate");

    await submitTask(db, a1, t!.id, {
      payload: { message: "UPI 123456 is a collector fact" },
      citations: ["https://example.org/source"],
    });

    for (const v of [a2, a3]) {
      const vt = await claimNext(db, v, { projectId: "collector-test", kind: "verify" });
      await submitTask(db, v, vt!.id, {
        verdict: "confirm",
        observed: { message: "upi 123456 is a collector FACT" }, // normalization makes this agree
      });
    }

    const pub = await db.select().from(entries).where(eq(entries.projectId, "collector-test"));
    expect(pub.length).toBe(1);
    expect(pub[0].factKey).toBe("upi 123456 is a collector fact");
  });

  it("rejects a stub-project payload that violates the project's own schema", async () => {
    registerModule(stub);
    const db = await createTestDb();
    await ensureProjects(db);
    await db.insert(tasks).values({
      id: randomUUID(),
      projectId: "collector-test",
      kind: "populate",
      payload: { topic: "x" },
    });
    const a1 = await mkAgent(db, "t-bad");
    const t = await claimNext(db, a1, { projectId: "collector-test" });
    await expect(
      submitTask(db, a1, t!.id, { payload: { wrong: "shape" }, citations: ["https://example.org/x"] }),
    ).rejects.toMatchObject({ status: 422, code: "invalid_payload" });
  });
});
