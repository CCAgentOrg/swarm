import { ensureReady } from "@/db/client";
import { adjudicate } from "@/core/admin";
import { errorResponse, json, readJson } from "@/lib/http";
import { safeTokenEqual } from "@/lib/secure";

export const dynamic = "force-dynamic";

/** Admin adjudication of flagged submissions. ADMIN_TOKEN-gated. */
export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const adminToken = process.env.ADMIN_TOKEN;
    const provided = req.headers.get("x-admin-token");
    if (!adminToken) {
      return json({ error: "admin_disabled", message: "ADMIN_TOKEN is not configured" }, 503);
    }
    if (!safeTokenEqual(provided, adminToken)) {
      return json({ error: "forbidden", message: "invalid admin token" }, 403);
    }

    const body = await readJson(req);
    if (typeof body.submissionId !== "string" || (body.verdict !== "verified" && body.verdict !== "rejected")) {
      return json(
        { error: "bad_request", message: '"submissionId" + "verdict" ("verified"|"rejected") required' },
        422,
      );
    }
    const result = await adjudicate(db, body.submissionId, body.verdict);
    if (!result.ok) return json({ error: "rejected", message: result.error }, 409);
    return json({ ok: true, submissionId: body.submissionId, verdict: body.verdict });
  } catch (e) {
    return errorResponse(e);
  }
}
