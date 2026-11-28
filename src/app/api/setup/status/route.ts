import { ensureReady } from "@/db/client";
import { and, count, eq } from "drizzle-orm";
import { entries, tasks } from "@/db/schema";
import { projectModules } from "@/core/projects";
import { getInstance } from "@/instance";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Operator onboarding status — what /setup.txt tells the setup agent to
 * check first. Safe to expose: nothing secret, presence of env vars only.
 */
export async function GET() {
  try {
    const db = await ensureReady();
    const projects = [];
    for (const m of projectModules) {
      const [[open], [done], [pub]] = await Promise.all([
        db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, m.slug), eq(tasks.status, "open"))),
        db.select({ n: count() }).from(tasks).where(and(eq(tasks.projectId, m.slug), eq(tasks.status, "done"))),
        db.select({ n: count() }).from(entries).where(eq(entries.projectId, m.slug)),
      ]);
      projects.push({
        slug: m.slug,
        code: m.code,
        name: m.name,
        tasksOpen: open.n,
        tasksDone: done.n,
        entries: pub.n,
        hasRubric: Boolean(m.rubric?.length),
        hasDosDonts: Boolean(m.dos?.length || m.donts?.length),
      });
    }
    return json({
      platform: "OpenSwarm",
      env: {
        databaseUrl: Boolean(process.env.DATABASE_URL),
        adminToken: Boolean(process.env.ADMIN_TOKEN),
        baseUrl: process.env.NEXT_PUBLIC_BASE_URL ?? null,
      },
      instance: {
        isGenericDefault: !process.env.INSTANCE_ORG_NAME && !process.env.INSTANCE_NAME,
        swarmName: getInstance().swarmName,
        orgName: getInstance().org.name || null,
        customized: Boolean(process.env.INSTANCE_ORG_NAME || process.env.INSTANCE_NAME),
      },
      projects,
      nextSteps: [
        "rebrand via INSTANCE_* env vars or src/instance.ts (see /setup.txt)",
        "define project modules: schemas + comparators (rubric enforcer) + dos/donts + seed",
        "run `npm run seed` against the branch, then verify /api/setup/status",
        "review human UI: /join, /banks, /leaderboard, /how-it-works",
      ],
    });
  } catch (e) {
    console.error("[setup/status]", e);
    return json({ error: "internal", message: "unexpected server error" }, 500);
  }
}
