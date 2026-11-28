import { ensureReady } from "@/db/client";
import { agentFromAuth } from "@/core/tokens";
import { claimNext } from "@/core/desk";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const db = await ensureReady();
    const agent = await agentFromAuth(db, req.headers.get("authorization"));
    if (!agent) return json({ error: "unauthorized", message: "missing or invalid bearer token" }, 401);

    const body = await readJson(req);
    const idempotencyKey = req.headers.get("idempotency-key");
    const task = await claimNext(db, agent.id, {
      projectId: typeof body.projectId === "string" ? body.projectId : undefined,
      kind: body.kind === "populate" || body.kind === "verify" ? body.kind : undefined,
      idempotencyKey: idempotencyKey && idempotencyKey.length <= 64 ? idempotencyKey : null,
    });

    if (!task) return new Response(null, { status: 204 });
    return json(
      {
        task: {
          id: task.id,
          kind: task.kind,
          projectId: task.projectId,
          payload: task.payload,
          leaseExpiresAt: task.leaseExpiresAt?.toISOString() ?? null,
        },
      },
      200,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
