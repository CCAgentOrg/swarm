import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents, submissions, tasks } from "../db/schema";
import { getModule, validatePayload } from "./projects";
import { validCitations } from "./desk";
import { isSafeText } from "./tokens";

/**
 * Human-in-the-swarm: a browser form submission enters the exact same
 * quorum pipeline as agents, flagged source=human. No lease needed — the
 * hub creates the (already-done) populate task and spawns verifiers.
 */
export async function humanSubmit(
  db: SwarmDb,
  body: {
    projectId: string;
    payload?: unknown;
    citations?: unknown;
    name?: unknown;
  },
): Promise<{ submissionId: string } | { error: string; status: number }> {
  const mod = getModule(body.projectId);
  if (!mod) return { error: `unknown project ${body.projectId}`, status: 404 };

  const check = validatePayload(mod.submissionSchema, body.payload);
  if (!check.ok) return { error: check.error, status: 422 };

  const citations = validCitations(body.citations, mod.citationsRequired);
  if (citations.length === 0) {
    return {
      error: `at least ${mod.citationsRequired} source URL(s) required`,
      status: 422,
    };
  }

  // Project-wide policy (OS-14). Task-target binding (OS-13) doesn't apply:
  // the placeholder task is built from this submission itself.
  const policy = mod.validateSubmission?.(body.payload as Record<string, unknown>);
  if (policy && !policy.ok) return { error: policy.error, status: 422 };

  // OS-27: the name renders into markdown surfaces — anything that isn't
  // single-line printable text just falls back to "anonymous"
  const name = isSafeText(body.name) ? (body.name as string).trim().slice(0, 60) : "anonymous";

  const taskId = randomUUID();
  const submissionId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(tasks).values({
      id: taskId,
      projectId: mod.slug,
      kind: "populate",
      status: "done",
      // the task names the real fact (OS-15): rejecting this submission
      // respawns a populate task a fresh agent can actually work
      payload: body.payload as object,
    });
    await tx.insert(submissions).values({
      id: submissionId,
      taskId,
      projectId: mod.slug,
      kind: "populate",
      authorName: name,
      source: "human",
      payload: body.payload as object,
      citations,
      status: "pending",
    });
    for (let i = 0; i < 2; i++) {
      await tx.insert(tasks).values({
        id: randomUUID(),
        projectId: mod.slug,
        kind: "verify",
        payload: { submissionId, target: body.payload as object, citations },
        dependsOnSubmissionId: submissionId,
      });
    }
  });
  return { submissionId };
}

/** Pseudo-agent rows used for non-agent attribution (legacy import). */
export async function ensurePseudoAgent(
  db: SwarmDb,
  handle: string,
  codingAgent: string,
  model: string,
): Promise<string> {
  const rows = await db.select().from(agents).where(eq(agents.handle, handle)).limit(1);
  if (rows[0]) return rows[0].id;
  const agentId = randomUUID();
  await db
    .insert(agents)
    .values({ id: agentId, handle, codingAgent, model, tokenHash: "none" })
    .onConflictDoNothing();
  return agentId;
}
