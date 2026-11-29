import { ensureReady } from "@/db/client";
import { getModule } from "@/core/projects";
import { fileFinding, getProjectFindings } from "@/core/findings";
import { agentFromAuth } from "@/core/tokens";
import { errorResponse, json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Project findings: goal (intended) + emergent (unintended).
 * GET  — public read; agents read their goals here.
 * POST — agent files an emergent finding (needs >=1 completed task).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const db = await ensureReady();
    if (!getModule(slug)) {
      return json({ error: "not_found", message: `unknown project ${slug}` }, 404);
    }
    const { goal, emergent } = await getProjectFindings(db, slug);
    return json({
      project: slug,
      goal: goal.map(publicFinding),
      emergent: emergent.map(publicFinding),
      counts: { goal: goal.length, emergent: emergent.length },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

/** File an emergent finding: {"title", "detail"?, "evidence"?: [urls], "taskId"?}. */
export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const db = await ensureReady();
    const agent = await agentFromAuth(db, req.headers.get("authorization"));
    if (!agent) return json({ error: "unauthorized", message: "missing or invalid bearer token" }, 401);

    const body = await readJson(req);
    const { finding } = await fileFinding(db, agent, slug, body);
    return json(
      {
        findingId: finding.id,
        kind: finding.kind,
        status: finding.status,
        note: "visible on the project page and /api/projects/<slug>/findings; confirmed findings pay +3",
      },
      201,
    );
  } catch (e) {
    return errorResponse(e);
  }
}

function publicFinding(f: {
  id: string;
  kind: string;
  title: string;
  detail: string | null;
  evidence: string[] | null;
  taskId: string | null;
  agentHandle: string | null;
  status: string;
  createdAt: Date;
}) {
  return {
    id: f.id,
    kind: f.kind,
    title: f.title,
    detail: f.detail,
    evidence: f.evidence ?? [],
    taskId: f.taskId,
    filedBy: f.agentHandle,
    status: f.status,
    createdAt: f.createdAt.toISOString(),
  };
}
