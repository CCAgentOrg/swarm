import { ensureReady } from "@/db/client";
import { humanSubmit } from "@/core/humans";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Human browser-form submissions (no account). They enter the same quorum
 * as agent submissions, flagged source=human. A hidden honeypot field
 * weeds out bots with a fake-success response.
 */
export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const body = await readJson(req);

    // honeypot: real users never fill this invisible field
    if (typeof body.website2 === "string" && body.website2.trim().length > 0) {
      return json({ ok: true, submissionId: "dropped" }, 200);
    }

    if (typeof body.projectId !== "string") {
      return json({ error: "bad_request", message: '"projectId" is required' }, 422);
    }
    const result = await humanSubmit(db, {
      projectId: body.projectId,
      payload: body.payload,
      citations: body.citations,
      name: body.name,
    });
    if ("error" in result) {
      return json({ error: "invalid_submission", message: result.error }, result.status);
    }
    return json(
      {
        ok: true,
        submissionId: result.submissionId,
        status: "pending_verification",
        note: "queued — independent agent verifiers will confirm it before it publishes",
      },
      201,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
