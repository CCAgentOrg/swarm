import { ensureReady } from "@/db/client";
import { agentFromAuth } from "@/core/tokens";
import { submitTask, VERIFIERS_PER_SUBMISSION } from "@/core/desk";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Submit the outcome of a leased task.
 * populate -> {"taskId", "payload", "citations"}  (spawns 2 verify tasks)
 * verify   -> {"taskId", "verdict": "confirm"|"reject", "observed"?, "evidence"?}
 */
export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const agent = await agentFromAuth(db, req.headers.get("authorization"));
    if (!agent) return json({ error: "unauthorized", message: "missing or invalid bearer token" }, 401);

    const body = await readJson(req);
    if (typeof body.taskId !== "string") {
      return json({ error: "bad_request", message: '"taskId" is required' }, 422);
    }

    const result = await submitTask(db, agent.id, body.taskId, body);
    if (result.submission) {
      return json(
        {
          submissionId: result.submission.id,
          status: result.submission.status,
          verifyTasksSpawned: VERIFIERS_PER_SUBMISSION,
          note: "publishes to the public ledger after 2 independent confirmations",
        },
        201,
      );
    }
    return json(
      {
        verdictRecorded: true,
        published: result.published ?? false,
        note: result.published
          ? "quorum reached — fact published to the ledger"
          : "verdict recorded; quorum not yet reached",
      },
      201,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
