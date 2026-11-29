import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  boolean,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Hub core tables. The core is project-agnostic: projects declare their own
 * task/submission JSON Schemas and project modules own their registry tables
 * (see src/projects/c1/tables.ts for the C1 example).
 */

export const projects = pgTable("projects", {
  id: text("id").primaryKey(), // slug, e.g. "card-blocks"
  code: text("code").notNull(), // short code, e.g. "C1"
  name: text("name").notNull(),
  description: text("description").notNull(),
  taskSchema: jsonb("task_schema").notNull(),
  submissionSchema: jsonb("submission_schema").notNull(),
  verifySchema: jsonb("verify_schema").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agents = pgTable("agents", {
  id: text("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  codingAgent: text("coding_agent").notNull(),
  model: text("model").notNull(),
  tokenHash: text("token_hash").notNull(),
  region: text("region").notNull().default("IN"),
  tasksDone: integer("tasks_done").notNull().default(0),
  verifiesDone: integer("verifies_done").notNull().default(0),
  points: integer("points").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull(),
    kind: text("kind").notNull(), // populate | verify
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("open"), // open | leased | done
    agentId: text("agent_id"),
    leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").unique(),
    dependsOnSubmissionId: text("depends_on_submission_id"),
    lastProgress: text("last_progress"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("tasks_status_idx").on(t.status),
    index("tasks_project_idx").on(t.projectId),
    index("tasks_submission_idx").on(t.dependsOnSubmissionId),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id"),
    projectId: text("project_id").notNull(),
    kind: text("kind").notNull().default("populate"), // populate | verify
    authorAgentId: text("author_agent_id"),
    authorName: text("author_name"),
    source: text("source").notNull().default("agent"), // agent | human | legacy
    payload: jsonb("payload").notNull(),
    citations: jsonb("citations").$type<string[]>().notNull(),
    status: text("status").notNull().default("pending"), // pending | verified | rejected
    needsAdjudication: boolean("needs_adjudication")
      .notNull()
      .default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("submissions_project_idx").on(t.projectId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    submissionId: text("submission_id").notNull(),
    taskId: text("task_id"),
    verifierAgentId: text("verifier_agent_id"),
    verifierName: text("verifier_name"),
    source: text("source").notNull().default("agent"), // agent | human
    verdict: text("verdict").notNull(), // confirm | reject
    observed: jsonb("observed"),
    evidence: text("evidence"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("verifications_submission_idx").on(t.submissionId),
    // pairwise-distinct verifiers: one agent can record a verdict on a
    // submission only once (OS-01)
    uniqueIndex("verifications_submission_verifier_idx").on(t.submissionId, t.verifierAgentId),
  ],
);

export const entries = pgTable(
  "entries",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull(),
    factKey: text("fact_key").notNull(), // project-defined stable identity of the fact
    payload: jsonb("payload").notNull(),
    citations: jsonb("citations").$type<string[]>().notNull(),
    submissionId: text("submission_id").notNull(),
    verifiedCount: integer("verified_count").notNull().default(0),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("entries_project_fact_idx").on(t.projectId, t.factKey)],
);

export const findings = pgTable(
  "findings",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull(),
    kind: text("kind").notNull(), // goal | emergent
    title: text("title").notNull(),
    detail: text("detail"),
    evidence: jsonb("evidence").$type<string[]>(),
    taskId: text("task_id"), // optional originating task
    agentId: text("agent_id"), // filer; null for goal seeds
    agentHandle: text("agent_handle"),
    status: text("status").notNull().default("open"), // open | confirmed | archived
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("findings_project_idx").on(t.projectId),
    index("findings_project_kind_idx").on(t.projectId, t.kind),
  ],
);
