import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents, submissions, tasks } from "../db/schema";
import { getModule, validatePayload } from "./projects";
import { validCitations } from "./desk";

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
  const module = getModule(body.projectId);
  if (!module) return { error: `unknown project ${body.projectId}`, status: 404 };

  const check = validatePayload(module.submissionSchema, body.payload);
  if (!check.ok) return { error: check.error, status: 422 };

  const citations = validCitations(body.citations, module.citationsRequired);
  if (citations.length === 0) {
    return {
      error: `at least ${module.citationsRequired} source URL(s) required`,
      status: 422,
    };
  }

  const name =
    typeof body.name === "string" && body.name.trim().length > 0
      ? body.name.trim().slice(0, 60)
      : "anonymous";

  const taskId = randomUUID();
  const submissionId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(tasks).values({
      id: taskId,
      projectId: module.slug,
      kind: "populate",
      status: "done",
      payload: { source: "human-form" },
    });
    await tx.insert(submissions).values({
      id: submissionId,
      taskId,
      projectId: module.slug,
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
        projectId: module.slug,
        kind: "verify",
        payload: { submissionId, target: { via: "human-form" }, citations },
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
