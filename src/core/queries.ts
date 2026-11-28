import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents, entries, submissions, tasks, verifications } from "../db/schema";
import { getContributorLeaderboard } from "./score";
import { projectModules } from "./projects";
import { computeBankScores, getAllC1Entries } from "../projects/c1";

/**
 * Read-side queries shared by pages, JSON APIs and the markdown parity
 * endpoints, so all three surfaces always agree.
 */

export interface LiveStats {
  agentsRegistered: number;
  activeAgents: number; // agents with a live lease right now
  tasks: { open: number; leased: number; done: number };
  submissions: { pending: number; verified: number; rejected: number };
  entries: Array<{ projectId: string; count: number }>;
  recent: Array<{
    at: string;
    kind: "submit" | "verify" | "publish";
    who: string;
    project: string;
    detail: string;
  }>;
}

export async function getLiveStats(db: SwarmDb): Promise<LiveStats> {
  const [[agentsTotal], [active], taskCounts, subCounts, entryCounts] = await Promise.all([
    db.select({ n: count() }).from(agents),
    db
      .select({ n: sql<number>`count(distinct ${tasks.agentId})` })
      .from(tasks)
      .where(and(eq(tasks.status, "leased"), gt(tasks.leaseExpiresAt, sql`now()`))),
    db
      .select({ status: tasks.status, n: count() })
      .from(tasks)
      .groupBy(tasks.status),
    db
      .select({ status: submissions.status, n: count() })
      .from(submissions)
      .groupBy(submissions.status),
    db
      .select({ projectId: entries.projectId, n: count() })
      .from(entries)
      .groupBy(entries.projectId),
  ]);

  const t: Record<string, number> = Object.fromEntries(taskCounts.map((r) => [r.status, r.n]));
  const s: Record<string, number> = Object.fromEntries(subCounts.map((r) => [r.status, r.n]));

  const recentSubs = await db
    .select({
      at: submissions.createdAt,
      id: submissions.id,
      project: submissions.projectId,
      source: submissions.source,
      who: agents.handle,
      name: submissions.authorName,
      status: submissions.status,
    })
    .from(submissions)
    .leftJoin(agents, eq(agents.id, submissions.authorAgentId))
    .orderBy(desc(submissions.createdAt))
    .limit(8);

  const recentVerifs = await db
    .select({
      at: verifications.createdAt,
      verdict: verifications.verdict,
      project: submissions.projectId,
      who: agents.handle,
      name: verifications.verifierName,
    })
    .from(verifications)
    .leftJoin(agents, eq(agents.id, verifications.verifierAgentId))
    .leftJoin(submissions, eq(submissions.id, verifications.submissionId))
    .orderBy(desc(verifications.createdAt))
    .limit(8);

  const recent = [
    ...recentSubs.map((r) => ({
      at: r.at.toISOString(),
      kind: "submit" as const,
      who: r.who ?? r.name ?? r.source,
      project: r.project,
      detail:
        r.status === "verified"
          ? "verified & published"
          : r.status === "rejected"
            ? "rejected by quorum"
            : r.source === "human"
              ? "human submission, awaiting verification"
              : "submitted, awaiting verification",
    })),
    ...recentVerifs.map((r) => ({
      at: r.at.toISOString(),
      kind: "verify" as const,
      who: r.who ?? r.name ?? "human",
      project: r.project ?? "?",
      detail: `verdict: ${r.verdict}`,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 12);

  return {
    agentsRegistered: agentsTotal.n,
    activeAgents: active.n,
    tasks: { open: t["open"] ?? 0, leased: t["leased"] ?? 0, done: t["done"] ?? 0 },
    submissions: { pending: s["pending"] ?? 0, verified: s["verified"] ?? 0, rejected: s["rejected"] ?? 0 },
    entries: entryCounts.map((r) => ({ projectId: r.projectId, count: r.n })),
    recent,
  };
}

export interface ProjectCard {
  slug: string;
  code: string;
  name: string;
  description: string;
  tasksOpen: number;
  tasksDone: number;
  entries: number;
}

export async function getProjectCards(db: SwarmDb): Promise<ProjectCard[]> {
  const cards: ProjectCard[] = [];
  for (const m of projectModules) {
    const [[open], [done], [pub]] = await Promise.all([
      db
        .select({ n: count() })
        .from(tasks)
        .where(and(eq(tasks.projectId, m.slug), eq(tasks.status, "open"))),
      db
        .select({ n: count() })
        .from(tasks)
        .where(and(eq(tasks.projectId, m.slug), eq(tasks.status, "done"))),
      db.select({ n: count() }).from(entries).where(eq(entries.projectId, m.slug)),
    ]);
    cards.push({
      slug: m.slug,
      code: m.code,
      name: m.name,
      description: m.description,
      tasksOpen: open.n,
      tasksDone: done.n,
      entries: pub.n,
    });
  }
  return cards;
}

export async function getLeaderboard(db: SwarmDb) {
  const contributors = await getContributorLeaderboard(db);
  const scores: Record<string, unknown[]> = {};
  if (projectModules.some((m) => m.slug === "card-blocks") && projectModules.find((m) => m.slug === "card-blocks")?.scoreSummary) {
    scores["card-blocks"] = (await computeBankScores(db)).slice(0, 50);
  }
  return { contributors, scores };
}

export interface SwarmEvent {
  at: string;
  type: "submit" | "verify" | "publish";
  actor: string;
  project: string;
  detail: string;
}

/**
 * Durable, replayable activity log (submissions + verifications merged).
 * Published facts surface as publish events derived from verified status.
 */
export async function getEvents(db: SwarmDb, limit = 100, since?: string): Promise<SwarmEvent[]> {
  const sinceDate = since ? new Date(since) : null;
  const sinceOk = sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;

  const subs = await db
    .select({
      at: submissions.createdAt,
      project: submissions.projectId,
      handle: agents.handle,
      name: submissions.authorName,
      source: submissions.source,
      status: submissions.status,
      factKey: entries.factKey,
    })
    .from(submissions)
    .leftJoin(agents, eq(agents.id, submissions.authorAgentId))
    .leftJoin(entries, eq(entries.submissionId, submissions.id))
    .orderBy(desc(submissions.createdAt))
    .limit(200);

  const vers = await db
    .select({
      at: verifications.createdAt,
      project: submissions.projectId,
      handle: agents.handle,
      name: verifications.verifierName,
      verdict: verifications.verdict,
    })
    .from(verifications)
    .leftJoin(agents, eq(agents.id, verifications.verifierAgentId))
    .leftJoin(submissions, eq(submissions.id, verifications.submissionId))
    .orderBy(desc(verifications.createdAt))
    .limit(200);

  let events: SwarmEvent[] = [];
  for (const s of subs) {
    const actor = s.handle ?? s.name ?? s.source;
    events.push({
      at: s.at.toISOString(),
      type: "submit",
      actor,
      project: s.project,
      detail:
        s.status === "verified"
          ? `finding verified & published${s.factKey ? ` — ${s.factKey}` : ""}`
          : s.status === "rejected"
            ? "finding rejected by quorum"
            : s.source === "human"
              ? "human finding submitted, awaiting verification"
              : "finding submitted, awaiting verification",
    });
  }
  for (const v of vers) {
    events.push({
      at: v.at.toISOString(),
      type: "verify",
      actor: v.handle ?? v.name ?? "human",
      project: v.project ?? "?",
      detail: `verdict: ${v.verdict}`,
    });
  }
  events.sort((a, b) => b.at.localeCompare(a.at));
  if (sinceOk) events = events.filter((e) => new Date(e.at) > sinceOk);
  return events.slice(0, limit);
}

export { computeBankScores, getAllC1Entries };
