/**
 * Idempotent seeder: registers project modules (schemas, registry rows,
 * tasks, baseline data). Safe to run repeatedly and against production
 * (it only ever adds what's missing). Run: npm run seed
 */
import { count } from "drizzle-orm";
import { loadEnvFile } from "../src/lib/env-file";

loadEnvFile(); // pick up .env.local (DATABASE_URL) before anything touches env

import { ensureReady } from "../src/db/client";
import { c1Banks } from "../src/projects/c1/tables";
import { tasks, entries, submissions } from "../src/db/schema";
import { projectModules } from "../src/core/projects";
import { getProjectCards } from "../src/core/queries";

async function main() {
  const db = await ensureReady();

  for (const m of projectModules) {
    console.log(`seeding project ${m.code} (${m.slug})…`);
    const result = await m.seed(db);
    console.log("  ", result);
  }

  const [banks] = await db.select({ n: count() }).from(c1Banks);
  const [taskRows] = await db.select({ n: count() }).from(tasks);
  const [subRows] = await db.select({ n: count() }).from(submissions);
  const [entryRows] = await db.select({ n: count() }).from(entries);
  const cards = await getProjectCards(db);

  console.log("\nSummary");
  console.log(`  banks:        ${banks.n}`);
  console.log(`  tasks:        ${taskRows.n}`);
  console.log(`  submissions:  ${subRows.n}`);
  console.log(`  entries:      ${entryRows.n}`);
  for (const c of cards) {
    console.log(`  ${c.code} ${c.slug}: ${c.tasksOpen} open / ${c.tasksDone} done / ${c.entries} published`);
  }
  console.log("\nDone. Start the hub with: npm run dev");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
