import { randomUUID } from "node:crypto";
import { and, asc, eq, lt, sql, count } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents, entries, submissions, tasks, verifications } from "../db/schema";
import { getModule, validatePayload, type ProjectModule } from "./projects";
import { compare } from "./comparators";
import { awardPoints } from "./score";

export const LEASE_MINUTES = 30;
export const MAX_LEASES_PER_AGENT = 3;
export const VERIFIERS_PER_SUBMISSION = 2;
export const POINTS = { acceptedSubmit: 10, matchingVerify: 5, badVerify: -3 };

export class DeskError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export type TaskRow = typeof tasks.$inferSelect;
export type SubmissionRow = typeof submissions.$inferSelect;

function id(): string {
  return randomUUID();
}

/**
 * Claim the next open task. Lazily reaps expired leases in the same pass —
 * this is why the hub needs no cron. Idempotency-Key replays return the same
 * task while its lease is alive.
 */
export async function claimNext(
  db: SwarmDb,
  agentId: string,
  opts: { projectId?: string; kind?: string; idempotencyKey?: string | null } = {},
): Promise<TaskRow | null> {
  return db.transaction(async (tx) => {
    // 1. reap expired leases (back to the queue's tail)
    await tx
      .update(tasks)
      .set({
        status: "open",
        agentId: null,
        leaseExpiresAt: null,
        lastProgress: null,
        createdAt: sql`now()`,
      })
      .where(and(eq(tasks.status, "leased"), lt(tasks.leaseExpiresAt, sql`now()`)));

    // 2. idempotent replay
    if (opts.idempotencyKey) {
      const rows = await tx
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.idempotencyKey, opts.idempotencyKey),
            eq(tasks.agentId, agentId),
            eq(tasks.status, "leased"),
          ),
        )
        .limit(1);
      if (rows[0]) return rows[0];
      // key already burned by a different agent -> reject, don't overwrite
      const others = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.idempotencyKey, opts.idempotencyKey))
        .limit(1);
      if (others[0]) {
        throw new DeskError(
          409,
          "idempotency_key_conflict",
          "Idempotency-Key already used by another agent; generate a fresh one",
        );
      }
    }

    // 3. lease limit
    const [{ n: held }] = await tx
      .select({ n: count() })
      .from(tasks)
      .where(and(eq(tasks.agentId, agentId), eq(tasks.status, "leased")));
    if (held >= MAX_LEASES_PER_AGENT) {
      throw new DeskError(
        429,
        "lease_limit",
        `agent already holds ${held} active leases (max ${MAX_LEASES_PER_AGENT}); finish or release one first`,
      );
    }

    // 4. pick FIFO candidate, skipping verify tasks this agent cannot take:
    //    pairwise-distinct verifiers (OS-01) — never take a verify task for a
    //    submission you already verified or whose sibling you hold leased
    const conds = [eq(tasks.status, "open")];
    if (opts.projectId) conds.push(eq(tasks.projectId, opts.projectId));
    if (opts.kind) conds.push(eq(tasks.kind, opts.kind));
    const candidates = await tx
      .select({ id: tasks.id, kind: tasks.kind, submissionId: tasks.dependsOnSubmissionId })
      .from(tasks)
      .where(and(...conds))
      .orderBy(asc(tasks.createdAt), asc(tasks.id))
      .limit(50);
    const verifiedByMe = await tx
      .select({ s: verifications.submissionId })
      .from(verifications)
      .where(eq(verifications.verifierAgentId, agentId));
    const leasedByMe = await tx
      .select({ s: tasks.dependsOnSubmissionId })
      .from(tasks)
      .where(
        and(
          eq(tasks.agentId, agentId),
          eq(tasks.status, "leased"),
          eq(tasks.kind, "verify"),
        ),
      );
    const blocked = new Set<string>(
      [...verifiedByMe, ...leasedByMe].map((r) => r.s).filter((s): s is string => Boolean(s)),
    );
    const candidateId = candidates.find(
      (c) => c.kind !== "verify" || !c.submissionId || !blocked.has(c.submissionId),
    )?.id;
    if (!candidateId) return null;

    // 5. atomic claim
    const claimed = await tx
      .update(tasks)
      .set({
        status: "leased",
        agentId,
        leaseExpiresAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
        idempotencyKey: opts.idempotencyKey ?? sql`idempotency_key`,
      })
      .where(and(eq(tasks.id, candidateId), eq(tasks.status, "open")))
      .returning();
    return claimed[0] ?? null;
  });
}

export async function beat(
  db: SwarmDb,
  agentId: string,
  taskId: string,
  progress?: string,
): Promise<TaskRow> {
  const updated = await db
    .update(tasks)
    .set({
      leaseExpiresAt: sql`now() + make_interval(mins => ${LEASE_MINUTES})`,
      ...(progress ? { lastProgress: progress.slice(0, 500) } : {}),
    })
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.agentId, agentId),
        eq(tasks.status, "leased"),
        sql`${tasks.leaseExpiresAt} > now()`,
      ),
    )
    .returning();
  if (!updated[0]) {
    throw new DeskError(410, "lease_lost", "no active lease on this task; claim again");
  }
  return updated[0];
}

export async function releaseTask(
  db: SwarmDb,
  agentId: string,
  taskId: string,
): Promise<void> {
  const updated = await db
    .update(tasks)
    .set({
      status: "open",
      agentId: null,
      leaseExpiresAt: null,
      lastProgress: null,
      createdAt: sql`now()`, // released tasks go to the back of the queue
    })
    .where(and(eq(tasks.id, taskId), eq(tasks.agentId, agentId), eq(tasks.status, "leased")))
    .returning();
  if (!updated[0]) {
    throw new DeskError(410, "lease_lost", "no active lease on this task");
  }
}

export function validCitations(citations: unknown, min: number): string[] {
  if (!Array.isArray(citations)) return [];
  const urls = citations.filter(
    (c): c is string =>
      typeof c === "string" && /^https?:\/\/[^\s]+$/i.test(c) && c.length <= 500,
  );
  return urls.length >= min ? urls.slice(0, 10) : [];
}

/** Default agreement: per top-level field, using the module's comparators. */
function genericAgrees(
  module: ProjectModule,
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): { ok: boolean; field?: string } {
  for (const [field, comparator] of Object.entries(module.comparators)) {
    if (!compare(comparator, a[field], b[field])) return { ok: false, field };
  }
  return { ok: true };
}

async function ownedLease(
  db: SwarmDb,
  agentId: string,
  taskId: string,
): Promise<TaskRow> {
  const rows = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  const task = rows[0];
  if (!task || task.agentId !== agentId || task.status !== "leased") {
    throw new DeskError(410, "lease_lost", "no active lease on this task");
  }
  if (task.leaseExpiresAt && task.leaseExpiresAt.getTime() < Date.now()) {
    throw new DeskError(410, "lease_lost", "lease expired; claim again");
  }
  return task;
}

/**
 * Submit the outcome of a leased task.
 *  - populate task: payload + citations -> pending submission + verify tasks
 *  - verify task:   verdict (+ observed re-extraction for confirms)
 */
export async function submitTask(
  db: SwarmDb,
  agentId: string,
  taskId: string,
  body: {
    payload?: unknown;
    citations?: unknown;
    verdict?: unknown;
    observed?: unknown;
    evidence?: unknown;
  },
): Promise<{
  submission?: SubmissionRow;
  verificationId?: string;
  published?: boolean;
  rejected?: boolean;
}> {
  const task = await ownedLease(db, agentId, taskId);
  const mod = getModule(task.projectId);
  if (!mod) throw new DeskError(500, "no_module", `unknown project ${task.projectId}`);

  if (task.kind === "populate") return submitPopulate(db, mod, task, agentId, body);
  if (task.kind === "verify") return submitVerify(db, mod, task, agentId, body);
  throw new DeskError(422, "bad_kind", `unknown task kind ${task.kind}`);
}

async function submitPopulate(
  db: SwarmDb,
  module: ProjectModule,
  task: TaskRow,
  agentId: string,
  body: { payload?: unknown; citations?: unknown },
) {
  const check = validatePayload(module.submissionSchema, body.payload);
  if (!check.ok) throw new DeskError(422, "invalid_payload", check.error);

  const citations = validCitations(body.citations, module.citationsRequired);
  if (citations.length === 0) {
    throw new DeskError(
      422,
      "citations_required",
      `at least ${module.citationsRequired} http(s) citation URL(s) required`,
    );
  }

  // Project-wide policy (OS-14) and task-target binding (OS-13): shape
  // validation alone doesn't pin a submission to the registry or the task.
  const policy = module.validateSubmission?.(body.payload as Record<string, unknown>);
  if (policy && !policy.ok) throw new DeskError(422, "invalid_submission", policy.error);
  const bound = module.bindSubmission?.(task.payload, body.payload as Record<string, unknown>);
  if (bound && !bound.ok) throw new DeskError(422, "unbound_submission", bound.error);

  const submissionId = id();
  const submission: SubmissionRow = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(submissions)
      .values({
        id: submissionId,
        taskId: task.id,
        projectId: task.projectId,
        kind: "populate",
        authorAgentId: agentId,
        source: "agent",
        payload: body.payload as object,
        citations,
        status: "pending",
      })
      .returning();

    // close the populate task
    await tx
      .update(tasks)
      .set({ status: "done", agentId: null, leaseExpiresAt: null })
      .where(eq(tasks.id, task.id));
    await tx
      .update(agents)
      .set({ tasksDone: sql`${agents.tasksDone} + 1` })
      .where(eq(agents.id, agentId));

    // spawn independent verification tasks
    for (let i = 0; i < VERIFIERS_PER_SUBMISSION; i++) {
      await tx.insert(tasks).values({
        id: id(),
        projectId: task.projectId,
        kind: "verify",
        payload: {
          submissionId,
          target: task.payload,
          citations: citations.slice(0, 3),
        },
        dependsOnSubmissionId: submissionId,
      });
    }
    return inserted[0];
  });
  return { submission };
}

async function submitVerify(
  db: SwarmDb,
  module: ProjectModule,
  task: TaskRow,
  agentId: string,
  body: { verdict?: unknown; observed?: unknown; evidence?: unknown },
) {
  if (body.verdict !== "confirm" && body.verdict !== "reject") {
    throw new DeskError(422, "invalid_verdict", 'verdict must be "confirm" or "reject"');
  }
  const submissionId = (task.payload as { submissionId?: string }).submissionId;
  if (!submissionId) {
    throw new DeskError(422, "bad_task", "verify task payload missing submissionId");
  }
  const rows = await db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1);
  const submission = rows[0];
  if (!submission || submission.status !== "pending") {
    // submission already finalized — close this task quietly
    await db
      .update(tasks)
      .set({ status: "done", agentId: null, leaseExpiresAt: null })
      .where(eq(tasks.id, task.id));
    throw new DeskError(410, "already_finalized", "submission is no longer pending");
  }
  if (submission.authorAgentId && submission.authorAgentId === agentId) {
    throw new DeskError(409, "self_verify", "verifier must differ from the submission author");
  }
  // Pairwise-distinct verifiers (OS-01): an agent may record a verdict on a
  // submission only once. Defense in depth behind the claim filter and the
  // (submission_id, verifier_agent_id) unique index.
  const [dup] = await db
    .select({ id: verifications.id })
    .from(verifications)
    .where(
      and(eq(verifications.submissionId, submissionId), eq(verifications.verifierAgentId, agentId)),
    )
    .limit(1);
  if (dup) {
    throw new DeskError(
      409,
      "duplicate_verify",
      "you already verified this submission; release the task — a distinct agent must take it",
    );
  }

  let verdict = body.verdict as "confirm" | "reject";
  const observed = body.observed ?? null;

  // Fail-closed: a "confirm" only counts if the verifier's independent
  // re-extraction agrees with the submission, field by field, per comparators.
  if (verdict === "confirm") {
    const check = validatePayload(module.verifySchema, observed);
    if (!check.ok) {
      verdict = "reject";
      body.evidence = `confirm rejected: observed payload invalid: ${check.error}`;
    } else {
      const payload = submission.payload as Record<string, unknown>;
      const obs = observed as Record<string, unknown>;
      const agree = module.payloadAgrees
        ? module.payloadAgrees(payload, obs)
        : genericAgrees(module, payload, obs);
      if (!agree.ok) {
        verdict = "reject";
        body.evidence = `field "${agree.field}" disagrees between submission and independent re-extraction`;
      }
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(verifications).values({
      id: id(),
      submissionId,
      taskId: task.id,
      verifierAgentId: agentId,
      source: "agent",
      verdict,
      observed,
      evidence: typeof body.evidence === "string" ? body.evidence.slice(0, 1000) : null,
    });
    await tx
      .update(tasks)
      .set({ status: "done", agentId: null, leaseExpiresAt: null })
      .where(eq(tasks.id, task.id));
    await tx
      .update(agents)
      .set({ verifiesDone: sql`${agents.verifiesDone} + 1` })
      .where(eq(agents.id, agentId));
  });

  const outcome = await evaluateQuorum(db, module, submissionId);
  return {
    verificationId: outcome.verificationId,
    published: outcome.published,
    rejected: outcome.rejected,
  };
}

export async function evaluateQuorum(
  db: SwarmDb,
  module: ProjectModule,
  submissionId: string,
): Promise<{ published?: boolean; rejected?: boolean; verificationId?: string }> {
  const verRows = await db
    .select()
    .from(verifications)
    .where(eq(verifications.submissionId, submissionId));
  const confirms = verRows.filter((v) => v.verdict === "confirm");
  const rejects = verRows.filter((v) => v.verdict === "reject");

  const subRows = await db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1);
  const submission = subRows[0];
  if (!submission || submission.status !== "pending") return {};

  // Fail-closed: any rejection finalizes the submission as rejected and
  // respawns a fresh populate task for the same fact.
  if (rejects.length > 0) {
    await db.transaction(async (tx) => {
      await tx
        .update(submissions)
        .set({ status: "rejected", needsAdjudication: confirms.length > 0 })
        .where(eq(submissions.id, submissionId));
      // close remaining open verify tasks for this submission
      await tx
        .update(tasks)
        .set({ status: "done" })
        .where(
          and(
            eq(tasks.dependsOnSubmissionId, submissionId),
            eq(tasks.kind, "verify"),
            eq(tasks.status, "open"),
          ),
        );
      // respawn a fresh populate task for the same target
      const origin = await tx.select().from(tasks).where(eq(tasks.id, submission.taskId ?? "")).limit(1);
      const target = origin[0]?.payload ?? { note: "original task payload unavailable" };
      await tx.insert(tasks).values({
        id: id(),
        projectId: submission.projectId,
        kind: "populate",
        payload: target,
      });
    });
    // scoring: verifiers who matched the outcome get +5, the author gets 0
    for (const v of rejects) if (v.verifierAgentId) await awardPoints(db, v.verifierAgentId, POINTS.matchingVerify);
    for (const v of confirms) if (v.verifierAgentId) await awardPoints(db, v.verifierAgentId, POINTS.badVerify);
    return { rejected: true };
  }

  // 2 independent confirms -> publish to the ledger
  if (confirms.length >= VERIFIERS_PER_SUBMISSION) {
    const payload = submission.payload as Record<string, unknown>;
    const factKey = module.identityKey(payload);
    await db.transaction(async (tx) => {
      await tx
        .update(submissions)
        .set({ status: "verified" })
        .where(eq(submissions.id, submissionId));
      await tx
        .insert(entries)
        .values({
          id: id(),
          projectId: submission.projectId,
          factKey,
          payload: submission.payload as object,
          citations: submission.citations,
          submissionId,
          verifiedCount: confirms.length,
        })
        .onConflictDoUpdate({
          target: [entries.projectId, entries.factKey],
          set: {
            payload: submission.payload as object,
            citations: submission.citations,
            submissionId,
            verifiedCount: sql`${entries.verifiedCount} + ${confirms.length}`,
            lastVerifiedAt: sql`now()`,
          },
        });
    });
    if (submission.authorAgentId) await awardPoints(db, submission.authorAgentId, POINTS.acceptedSubmit);
    for (const v of confirms) if (v.verifierAgentId) await awardPoints(db, v.verifierAgentId, POINTS.matchingVerify);
    return { published: true };
  }

  return {};
}
