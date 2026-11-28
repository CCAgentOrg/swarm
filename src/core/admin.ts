import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { entries, submissions, tasks, verifications } from "../db/schema";
import { getModule } from "./projects";
import { awardPoints } from "./score";
import { POINTS } from "./desk";

/**
 * Human adjudication for flagged submissions (confirm + reject conflict).
 * ADMIN_TOKEN-gated. 'verified' publishes the fact to the ledger and settles
 * points (matching verifiers +5, contradicting ones -3); 'rejected' just
 * clears the flag (reject path already respawned a populate task).
 */
export async function adjudicate(
  db: SwarmDb,
  submissionId: string,
  finalVerdict: "verified" | "rejected",
): Promise<{ ok: boolean; error?: string }> {
  const rows = await db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1);
  const submission = rows[0];
  if (!submission) return { ok: false, error: "unknown submission" };
  if (!submission.needsAdjudication && submission.status === "pending") {
    return { ok: false, error: "submission is not awaiting adjudication" };
  }
  const module = getModule(submission.projectId);
  if (!module) return { ok: false, error: "unknown project" };

  const verRows = await db
    .select()
    .from(verifications)
    .where(eq(verifications.submissionId, submissionId));

  if (finalVerdict === "verified") {
    const payload = submission.payload as Record<string, unknown>;
    const factKey = module.identityKey(payload);
    await db.transaction(async (tx) => {
      await tx
        .update(submissions)
        .set({ status: "verified", needsAdjudication: false })
        .where(eq(submissions.id, submissionId));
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
    });
    if (submission.authorAgentId) await awardPoints(db, submission.authorAgentId, POINTS.acceptedSubmit);
    for (const v of verRows) {
      if (!v.verifierAgentId) continue;
      await awardPoints(db, v.verifierAgentId, v.verdict === "confirm" ? POINTS.matchingVerify : POINTS.badVerify);
    }
    return { ok: true };
  }

  await db
    .update(submissions)
    .set({ needsAdjudication: false })
    .where(eq(submissions.id, submissionId));
  return { ok: true };
}
