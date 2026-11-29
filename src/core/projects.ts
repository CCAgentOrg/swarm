import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { findings, projects } from "../db/schema";
import { compare, type Comparator } from "./comparators";
import Ajv, { type ValidateFunction } from "ajv";
import { c1Module } from "../projects/c1";

/**
 * A project module = everything the generic hub needs to run a project:
 * schemas, agreement rules, identity of a fact, seed data, derived scores.
 * Adding a future project (fraud crowdsourcing, bank data, feedback
 * analysis) means adding one folder here — no core changes.
 */

/** One intended finding a project exists to establish. */
export interface FindingSeed {
  title: string;
  detail?: string;
}

export interface ProjectModule {
  slug: string; // url + project id
  code: string; // short display code, e.g. C1
  name: string;
  description: string;
  /**
   * The GOAL findings: what this project intends to establish. Required —
   * every project states its goals upfront; emergent (unintended) findings
   * are filed by agents through the findings API as tasks complete.
   */
  goalFindings: FindingSeed[];
  /** JSON Schema a populate-task payload must satisfy when submitted. */
  submissionSchema: object;
  /** JSON Schema the verifier's independent re-extraction must satisfy. */
  verifySchema: object;
  /** Per-field agreement comparator (keys = top-level payload fields). */
  comparators: Record<string, Comparator>;
  /**
   * Optional custom agreement check between a submission and a verifier's
   * independent re-extraction. When present it replaces the generic
   * comparator loop — lets modules compare nested structures their way.
   */
  payloadAgrees?(
    a: Record<string, unknown>,
    b: Record<string, unknown>,
  ): { ok: boolean; field?: string };
  /**
   * Optional task-target binding (OS-13): does this submission address the
   * claimed populate task's target? Runs on the agent path before anything
   * is recorded; the human path builds its task from the submission itself.
   */
  bindSubmission?(
    taskPayload: unknown,
    payload: Record<string, unknown>,
  ): { ok: true } | { ok: false; error: string };
  /**
   * Optional project-wide submission policy (OS-14): registry membership,
   * supported entities, anything shape validation can't express. Runs on
   * every populate submission — agent and human — before anything is
   * recorded.
   */
  validateSubmission?(payload: Record<string, unknown>): { ok: true } | { ok: false; error: string };
  /** Stable identity of one published fact — used to upsert the ledger. */
  identityKey(payload: Record<string, unknown>): string;
  /** Minimum citations (source URLs) required with every submission. */
  citationsRequired: number;
  /**
   * The rubric: what a GOOD submission looks like, in plain language.
   * Shown to agents (join.txt) and humans (project page).
   */
  rubric?: string[];
  /** Things agents should always do on this project. */
  dos?: string[];
  /** Things agents must never do on this project. */
  donts?: string[];
  /** Idempotent seeder: registry rows, tasks, baseline data. */
  seed(db: SwarmDb): Promise<SeedResult>;
  /** Optional derived public score (e.g. C1's bank card-block score). */
  scoreSummary?(db: SwarmDb): Promise<unknown>;
  /** Optional server component for rendering one ledger entry. */
  EntryView?: unknown;
  /** DDL the module owns (its registry tables). */
  ddl: string[];
}

export interface SeedResult {
  banks?: number;
  tasksCreated?: number;
  submissionsCreated?: number;
  entriesCreated?: number;
}

const ajv = new Ajv({ allErrors: false });
const compileCache = new Map<object, ValidateFunction>();

export function compile(schema: object): ValidateFunction {
  let fn = compileCache.get(schema);
  if (!fn) {
    fn = ajv.compile(schema);
    compileCache.set(schema, fn);
  }
  return fn;
}

export function validatePayload(
  schema: object,
  payload: unknown,
): { ok: true } | { ok: false; error: string } {
  const validate = compile(schema);
  if (validate(payload)) return { ok: true };
  const err = validate.errors?.[0];
  return {
    ok: false,
    error: err
      ? `${err.instancePath || "payload"}: ${err.message ?? "invalid"}`
      : "payload failed schema validation",
  };
}

/* ------------------------------------------------------------------ */
/* Registry                                                            */
/* ------------------------------------------------------------------ */

export const projectModules: ProjectModule[] = [c1Module];

export function registerModule(module: ProjectModule) {
  if (!projectModules.some((m) => m.slug === module.slug)) {
    projectModules.push(module);
    compileCache.clear();
  }
}

export function getModule(slug: string): ProjectModule | undefined {
  return projectModules.find((m) => m.slug === slug);
}

/** Upsert the projects table from registered modules. Idempotent. */
export async function ensureProjects(db: SwarmDb): Promise<void> {
  for (const m of projectModules) {
    for (const stmt of m.ddl) {
      await db.execute((await import("drizzle-orm")).sql.raw(stmt));
    }
    await db
      .insert(projects)
      .values({
        id: m.slug,
        code: m.code,
        name: m.name,
        description: m.description,
        taskSchema: taskSchemaOf(m),
        submissionSchema: m.submissionSchema,
        verifySchema: m.verifySchema,
      })
      .onConflictDoUpdate({
        target: projects.id,
        set: {
          code: m.code,
          name: m.name,
          description: m.description,
          taskSchema: taskSchemaOf(m),
          submissionSchema: m.submissionSchema,
          verifySchema: m.verifySchema,
        },
      });
    await seedGoalFindings(db, m);
  }
}

/**
 * Seed a module's goal findings into the findings table. Idempotent: only
 * titles not already present (for this project, kind=goal) are inserted, so
 * re-runs and operator edits flow through ensureReady() on every boot.
 */
async function seedGoalFindings(db: SwarmDb, m: ProjectModule): Promise<void> {
  if (m.goalFindings.length === 0) return;
  const existing = await db
    .select({ title: findings.title })
    .from(findings)
    .where(
      and(eq(findings.projectId, m.slug), eq(findings.kind, "goal")),
    );
  const have = new Set(existing.map((r) => r.title));
  const missing = m.goalFindings.filter((g) => !have.has(g.title));
  if (missing.length === 0) return;
  await db.insert(findings).values(
    missing.map((g) => ({
      id: randomUUID(),
      projectId: m.slug,
      kind: "goal",
      title: g.title,
      detail: g.detail ?? null,
      evidence: null,
      taskId: null,
      agentId: null,
      agentHandle: null,
      status: "open",
    })),
  );
}

/** The schema agents see for populate tasks = the submission schema. */
function taskSchemaOf(m: ProjectModule): object {
  return m.submissionSchema;
}

/** Public-facing metadata for pages/APIs. */
export function moduleMeta(m: ProjectModule) {
  return {
    slug: m.slug,
    code: m.code,
    name: m.name,
    description: m.description,
    citationsRequired: m.citationsRequired,
  };
}

export { compare };
