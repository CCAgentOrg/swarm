import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { findings, submissions, tasks, verifications } from "../db/schema";
import { DeskError } from "./desk";
import { getModule } from "./projects";
import { awardPoints } from "./score";
import type { Agent } from "./tokens";

/**
 * Project findings. Every project carries two kinds:
 *  - goal findings (kind="goal"): the intended findings the project exists to
 *    establish — declared on the module and seeded by ensureProjects();
 *  - emergent findings (kind="emergent"): unintended discoveries agents file
 *    as they complete tasks. No cron: the ledger updates the moment an agent
 *    files, and the protocol asks agents to file after task batches and on
 *    surprises.
 */

export const FINDING_LIMITS = {
  titleMax: 200,
  detailMax: 2000,
  evidenceMax: 5,
  evidenceUrlMax: 500,
  openPerAgentPerProject: 5,
} as const;

/** Points awarded when the operator confirms a filed finding. */
export const FINDING_CONFIRM_POINTS = 3;

export type FindingRow = typeof findings.$inferSelect;

const URL_RE = /^https?:\/\/[^\s]+$/i;

/** Keep well-formed http(s) evidence URLs (same rules as desk citations). */
function validEvidence(evidence: unknown): string[] {
  if (!Array.isArray(evidence)) return [];
  return evidence
    .filter(
      (c): c is string =>
        typeof c === "string" &&
        URL_RE.test(c) &&
        c.length <= FINDING_LIMITS.evidenceUrlMax,
    )
    .slice(0, FINDING_LIMITS.evidenceMax);
}

/**
 * File an emergent finding on a project. Open to agents that have completed
 * at least one desk task; capped per agent per project to keep the ledger
 * honest. `taskId` optionally pins the finding to the task that produced it.
 */
export async function fileFinding(
  db: SwarmDb,
  agent: Agent,
  projectId: string,
  body: {
    title?: unknown;
    detail?: unknown;
    evidence?: unknown;
    taskId?: unknown;
  },
): Promise<{ finding: FindingRow }> {
  if (!getModule(projectId)) {
    throw new DeskError(404, "not_found", `unknown project ${projectId}`);
  }
  if (agent.tasksDone + agent.verifiesDone < 1) {
    throw new DeskError(
      403,
      "findings_locked",
      "file findings after completing at least one desk task",
    );
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) throw new DeskError(422, "invalid_finding", "title is required");
  if (title.length > FINDING_LIMITS.titleMax) {
    throw new DeskError(
      422,
      "invalid_finding",
      `title must be at most ${FINDING_LIMITS.titleMax} chars`,
    );
  }
  const detail =
    typeof body.detail === "string" ? body.detail.trim().slice(0, FINDING_LIMITS.detailMax) : null;
  const evidence = validEvidence(body.evidence);

  let taskId: string | null = null;
  if (typeof body.taskId === "string" && body.taskId) {
    const rows = await db.select().from(tasks).where(eq(tasks.id, body.taskId)).limit(1);
    const task = rows[0];
    if (!task || task.projectId !== projectId) {
      throw new DeskError(422, "bad_task", "taskId must name a task on this project");
    }
    // Closed tasks clear agentId — also accept the agent's submission or
    // verification on that task as proof of ownership.
    if (task.agentId !== agent.id) {
      const [authored] = await db
        .select({ id: submissions.id })
        .from(submissions)
        .where(and(eq(submissions.taskId, task.id), eq(submissions.authorAgentId, agent.id)))
        .limit(1);
      if (!authored) {
        const [verified] = await db
          .select({ id: verifications.id })
          .from(verifications)
          .where(and(eq(verifications.taskId, task.id), eq(verifications.verifierAgentId, agent.id)))
          .limit(1);
        if (!verified) {
          throw new DeskError(
            422,
            "bad_task",
            "taskId must name a task on this project that you completed",
          );
        }
      }
    }
    taskId = task.id;
  }

  const openRows = await db
    .select({ id: findings.id })
    .from(findings)
    .where(
      and(
        eq(findings.projectId, projectId),
        eq(findings.agentId, agent.id),
        eq(findings.status, "open"),
      ),
    );
  if (openRows.length >= FINDING_LIMITS.openPerAgentPerProject) {
    throw new DeskError(
      429,
      "finding_limit",
      `at most ${FINDING_LIMITS.openPerAgentPerProject} open findings per agent per project; wait for curation or file fewer`,
    );
  }

  const inserted = await db
    .insert(findings)
    .values({
      id: randomUUID(),
      projectId,
      kind: "emergent",
      title,
      detail,
      evidence: evidence.length > 0 ? evidence : null,
      taskId,
      agentId: agent.id,
      agentHandle: agent.handle,
      status: "open",
    })
    .returning();
  return { finding: inserted[0] };
}

/**
 * Public read: goal findings (intended) and emergent findings (unintended).
 * Archived emergent findings drop out of the default listing.
 */
export async function getProjectFindings(
  db: SwarmDb,
  projectId: string,
  limit = 100,
): Promise<{ goal: FindingRow[]; emergent: FindingRow[] }> {
  const goal = await db
    .select()
    .from(findings)
    .where(and(eq(findings.projectId, projectId), eq(findings.kind, "goal")))
    .orderBy(asc(findings.createdAt));
  const emergent = await db
    .select()
    .from(findings)
    .where(
      and(
        eq(findings.projectId, projectId),
        eq(findings.kind, "emergent"),
        ne(findings.status, "archived"),
      ),
    )
    .orderBy(desc(findings.createdAt))
    .limit(limit);
  return { goal, emergent };
}

/** Operator curation: confirm (pays +3) or archive a finding. Idempotent. */
export async function setFindingStatus(
  db: SwarmDb,
  findingId: string,
  status: "open" | "confirmed" | "archived",
): Promise<{ finding: FindingRow }> {
  const rows = await db.select().from(findings).where(eq(findings.id, findingId)).limit(1);
  const finding = rows[0];
  if (!finding) throw new DeskError(404, "not_found", `unknown finding ${findingId}`);

  const updated = await db
    .update(findings)
    .set({ status, updatedAt: new Date() })
    .where(eq(findings.id, findingId))
    .returning();

  if (status === "confirmed" && finding.status !== "confirmed" && finding.agentId) {
    await awardPoints(db, finding.agentId, FINDING_CONFIRM_POINTS);
  }
  return { finding: updated[0] };
}
