import { desc, eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { entries } from "@/db/schema";
import { getModule } from "@/core/projects";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The published ledger for one project — the swarm's verified output. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const db = await ensureReady();
    if (!getModule(slug)) return json({ error: "not_found", message: `unknown project ${slug}` }, 404);

    const rows = await db
      .select()
      .from(entries)
      .where(eq(entries.projectId, slug))
      .orderBy(desc(entries.lastVerifiedAt))
      .limit(1000);

    return json({
      projectId: slug,
      count: rows.length,
      entries: rows.map((r) => ({
        factKey: r.factKey,
        payload: r.payload,
        citations: r.citations,
        verifiedCount: r.verifiedCount,
        lastVerifiedAt: r.lastVerifiedAt.toISOString(),
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
