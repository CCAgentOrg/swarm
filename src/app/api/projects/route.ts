import { ensureReady } from "@/db/client";
import { getProjectCards } from "@/core/queries";
import { projectModules, moduleMeta } from "@/core/projects";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await ensureReady();
    const cards = await getProjectCards(db);
    return json({
      projects: projectModules.map((m) => {
        const card = cards.find((c) => c.slug === m.slug);
        return {
          ...moduleMeta(m),
          tasksOpen: card?.tasksOpen ?? 0,
          tasksDone: card?.tasksDone ?? 0,
          entries: card?.entries ?? 0,
        };
      }),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
