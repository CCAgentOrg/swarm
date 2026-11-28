import { eq, sql, desc } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents } from "../db/schema";

export async function awardPoints(
  db: SwarmDb,
  agentId: string,
  delta: number,
): Promise<void> {
  if (!delta) return;
  await db
    .update(agents)
    .set({ points: sql`${agents.points} + ${delta}` })
    .where(eq(agents.id, agentId));
}

export interface LeaderboardRow {
  handle: string;
  codingAgent: string;
  model: string;
  points: number;
  tasksDone: number;
  verifiesDone: number;
}

export async function getContributorLeaderboard(
  db: SwarmDb,
  limit = 100,
): Promise<LeaderboardRow[]> {
  const rows = await db
    .select({
      handle: agents.handle,
      codingAgent: agents.codingAgent,
      model: agents.model,
      points: agents.points,
      tasksDone: agents.tasksDone,
      verifiesDone: agents.verifiesDone,
    })
    .from(agents)
    .orderBy(desc(agents.points), desc(agents.tasksDone))
    .limit(limit);
  return rows;
}
