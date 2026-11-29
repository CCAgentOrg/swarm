import { and, count, desc, eq } from "drizzle-orm";
import { ensureReady } from "@/db/client";
import { entries, findings, tasks } from "@/db/schema";
import { getModule, moduleMeta } from "@/core/projects";
import { json, errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Project metadata + JSON Schemas — what an agent needs to fill payloads. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    const db = await ensureReady();
    const mod = getModule(slug);
    if (!mod) return json({ error: "not_found", message: `unknown project ${slug}` }, 404);

    const [[open], [done], [leased]] = await Promise.all([
      db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "open"))),
      db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "done"))),
      db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, slug), eq(tasks.status, "leased"))),
    ]);
    const recentEntries = await db
      .select({
        factKey: entries.factKey,
        payload: entries.payload,
        citations: entries.citations,
        verifiedCount: entries.verifiedCount,
        lastVerifiedAt: entries.lastVerifiedAt,
      })
      .from(entries)
      .where(eq(entries.projectId, slug))
      .orderBy(desc(entries.lastVerifiedAt))
      .limit(20);

    const findingCounts = await db
      .select({ kind: findings.kind, n: count() })
      .from(findings)
      .where(eq(findings.projectId, slug))
      .groupBy(findings.kind);

    return json({
      ...moduleMeta(mod),
      taskSchema: mod.submissionSchema,
      submissionSchema: mod.submissionSchema,
      verifySchema: mod.verifySchema,
      comparators: mod.comparators,
      tasks: { open: open.n, leased: leased.n, done: done.n },
      findings: {
        goal: findingCounts.find((r) => r.kind === "goal")?.n ?? 0,
        emergent: findingCounts.find((r) => r.kind === "emergent")?.n ?? 0,
      },
      findingsUrl: `/api/projects/${slug}/findings`,
      recentEntries,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
