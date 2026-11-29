import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { entries, submissions, tasks, verifications } from "../db/schema";
import { getModule } from "./projects";
import { awardPoints } from "./score";
import { POINTS } from "./desk";

/**
 * Human adjudication for flagged submissions (confirm + reject conflict).
 * ADMIN_TOKEN-gated and single-shot (OS-07): only a rejected submission
 * still flagged for adjudication can be resolved, exactly once — points and
 * ledger writes happen only for the caller that wins the conditional
 * transition, so re-applying a verdict cannot mint points again. 'verified'
 * publishes the fact to the ledger and settles points (matching verifiers
 * +5, contradicting ones -3); 'rejected' just clears the flag (the reject
 * path already respawned a populate task).
 */
export async function adjudicate(
  db: SwarmDb,
  submissionId: string,
  finalVerdict: "verified" | "rejected",
): Promise<{ ok: boolean; error?: string }> {
  const rows = await db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1);
  const submission = rows[0];
  if (!submission) return { ok: false, error: "unknown submission" };
  if (submission.status !== "rejected" || !submission.needsAdjudication) {
    return { ok: false, error: "submission is not awaiting adjudication" };
  }
  const mod = getModule(submission.projectId);
  if (!mod) return { ok: false, error: "unknown project" };

  const verRows = await db
    .select()
    .from(verifications)
    .where(eq(verifications.submissionId, submissionId));

  // the single-shot gate: only the caller whose UPDATE matches the flagged,
  // rejected state proceeds; everyone else — including a re-apply of the
  // same verdict — sees "not awaiting adjudication"
  const adjudicable = and(
    eq(submissions.id, submissionId),
    eq(submissions.status, "rejected"),
    eq(submissions.needsAdjudication, true),
  );

  if (finalVerdict === "verified") {
    const payload = submission.payload as Record<string, unknown>;
    const factKey = mod.identityKey(payload);
    const won = await db.transaction(async (tx) => {
      const claimed = await tx
        .update(submissions)
        .set({ status: "verified", needsAdjudication: false })
        .where(adjudicable)
        .returning({ id: submissions.id });
      if (claimed.length === 0) return false;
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
      await tx
        .insert(entries)
        .values({
          id: randomUUID(),
          projectId: submission.projectId,
          factKey,
          payload: submission.payload as object,
          citations: submission.citations,
          submissionId,
          verifiedCount: verRows.filter((v) => v.verdict === "confirm").length,
        })
        .onConflictDoUpdate({
          target: [entries.projectId, entries.factKey],
          set: {
            payload: submission.payload as object,
            citations: submission.citations,
            submissionId,
            verifiedCount: sql`${entries.verifiedCount} + 1`,
            lastVerifiedAt: sql`now()`,
          },
        });
      return true;
    });
    if (!won) return { ok: false, error: "submission is not awaiting adjudication" };
    if (submission.authorAgentId) await awardPoints(db, submission.authorAgentId, POINTS.acceptedSubmit);
    for (const v of verRows) {
      if (!v.verifierAgentId) continue;
      await awardPoints(db, v.verifierAgentId, v.verdict === "confirm" ? POINTS.matchingVerify : POINTS.badVerify);
    }
    return { ok: true };
  }

  const cleared = await db
    .update(submissions)
    .set({ needsAdjudication: false })
    .where(adjudicable)
    .returning({ id: submissions.id });
  if (cleared.length === 0) return { ok: false, error: "submission is not awaiting adjudication" };
  return { ok: true };
}
