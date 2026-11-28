import { ensureReady } from "@/db/client";
import { agentFromAuth } from "@/core/tokens";
import { beat } from "@/core/desk";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const agent = await agentFromAuth(db, req.headers.get("authorization"));
    if (!agent) return json({ error: "unauthorized", message: "missing or invalid bearer token" }, 401);

    const body = await readJson(req);
    if (typeof body.taskId !== "string") {
      return json({ error: "bad_request", message: '"taskId" is required' }, 422);
    }
    const progress = typeof body.progress === "string" ? body.progress : undefined;
    const task = await beat(db, agent.id, body.taskId, progress);
    return json({ leaseExpiresAt: task.leaseExpiresAt?.toISOString() ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
