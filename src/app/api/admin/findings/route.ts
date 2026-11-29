import { ensureReady } from "@/db/client";
import { setFindingStatus } from "@/core/findings";
import { errorResponse, json, readJson } from "@/lib/http";
import { safeTokenEqual } from "@/lib/secure";

export const dynamic = "force-dynamic";

/**
 * Operator curation of project findings. ADMIN_TOKEN-gated.
 * {"findingId", "status": "confirmed"|"archived"|"open"} — confirming pays
 * +3 to the filing agent.
 */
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
    if (
      typeof body.findingId !== "string" ||
      (body.status !== "confirmed" && body.status !== "archived" && body.status !== "open")
    ) {
      return json(
        { error: "bad_request", message: '"findingId" + "status" ("confirmed"|"archived"|"open") required' },
        422,
      );
    }
    const { finding } = await setFindingStatus(db, body.findingId, body.status);
    return json({ ok: true, findingId: finding.id, status: finding.status });
  } catch (e) {
    return errorResponse(e);
  }
}
