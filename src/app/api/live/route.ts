import { ensureReady } from "@/db/client";
import { getLiveStats } from "@/core/queries";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await ensureReady();
    return json(await getLiveStats(db));
  } catch (e) {
    return errorResponse(e);
  }
}
