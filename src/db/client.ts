import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import * as schema from "./schema";
import { sql } from "drizzle-orm";
import { CORE_DDL } from "./ddl";

/**
 * Dual-driver client:
 *  - DATABASE_URL set (Neon / any Postgres)  -> postgres-js, for production
 *  - otherwise                              -> embedded PGlite (WASM Postgres),
 *    file-backed when SWARM_PGDATA is set, in-memory otherwise. Zero-config dev.
 */
// Both drivers share the same query-builder surface; the abstract query-result
// HKT keeps the union drivers behind one type for application code.
export type SwarmDb = PgDatabase<PgQueryResultHKT, typeof schema>;

let _db: SwarmDb | null = null;
let _ready: Promise<SwarmDb> | null = null;

async function buildDb(): Promise<SwarmDb> {
  const url = process.env.DATABASE_URL;
  if (url && !url.startsWith("pglite:")) {
    const client = postgres(url, { prepare: false, max: 5 });
    return drizzlePg(client, { schema }) as unknown as SwarmDb;
  }
  // Lazy import: PGlite is a large WASM bundle and must stay external in the
  // Next.js server build (see serverExternalPackages in next.config.ts).
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = process.env.SWARM_PGDATA;
  const client = dataDir ? new PGlite(dataDir) : new PGlite();
  return drizzlePglite(client, { schema }) as unknown as SwarmDb;
}

export async function getDb(): Promise<SwarmDb> {
  if (!_db) _db = await buildDb();
  return _db;
}

async function runDdl(db: SwarmDb, statements: string[]) {
  for (const stmt of statements) {
    await db.execute(sql.raw(stmt));
  }
}

export async function ensureSchema(db: SwarmDb): Promise<void> {
  await runDdl(db, CORE_DDL);
}

/**
 * One-call bootstrap used by every route/page/script: get a DB and make sure
 * core + project tables exist. Cached per process.
 */
export async function ensureReady(): Promise<SwarmDb> {
  if (_ready) return _ready;
  _ready = (async () => {
    const db = await getDb();
    await ensureSchema(db);
    const { ensureProjects } = await import("../core/projects");
    await ensureProjects(db);
    return db;
  })();
  return _ready;
}

/** Test helper: a fresh, isolated DB (in-memory PGlite by default). */
export async function createTestDb(
  statements: string[] = [],
): Promise<SwarmDb> {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite();
  const db = drizzlePglite(client, { schema }) as unknown as SwarmDb;
  await ensureSchema(db);
  for (const stmt of statements) await db.execute(sql.raw(stmt));
  return db;
}
