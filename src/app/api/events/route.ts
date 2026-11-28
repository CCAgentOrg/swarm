import { ensureReady } from "@/db/client";
import { getEvents } from "@/core/queries";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Durable, replayable swarm activity log. `?since=<iso>` filters forward. */
export async function GET(req: Request) {
  try {
    const db = await ensureReady();
    const url = new URL(req.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 500);
    const since = url.searchParams.get("since") ?? undefined;
    const events = await getEvents(db, limit, since);
    return json({
      count: events.length,
      events,
      hint: "poll with ?since=<last event at> to replay new events",
    });
  } catch (e) {
    return errorResponse(e);
  }
}
