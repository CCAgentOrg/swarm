import { ensureReady } from "@/db/client";
import { getLeaderboard } from "@/core/queries";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await ensureReady();
    return json(await getLeaderboard(db));
  } catch (e) {
    return errorResponse(e);
  }
}
