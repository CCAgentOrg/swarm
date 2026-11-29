/**
 * Idempotent DDL for hub core tables. Kept in raw SQL so the hub can
 * self-initialise against any Postgres (Neon in prod, embedded PGlite in
 * dev/tests) without a migration step. Must stay in sync with schema.ts.
 */
export const CORE_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS projects (
    id text PRIMARY KEY,
    code text NOT NULL,
    name text NOT NULL,
    description text NOT NULL,
    task_schema jsonb NOT NULL,
    submission_schema jsonb NOT NULL,
    verify_schema jsonb NOT NULL,
    status text NOT NULL DEFAULT 'active',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS agents (
    id text PRIMARY KEY,
    handle text NOT NULL UNIQUE,
    coding_agent text NOT NULL,
    model text NOT NULL,
    token_hash text NOT NULL,
    region text NOT NULL DEFAULT 'IN',
    tasks_done integer NOT NULL DEFAULT 0,
    verifies_done integer NOT NULL DEFAULT 0,
    points integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id text PRIMARY KEY,
    project_id text NOT NULL,
    kind text NOT NULL,
    payload jsonb NOT NULL,
    status text NOT NULL DEFAULT 'open',
    agent_id text,
    lease_expires_at timestamptz,
    idempotency_key text UNIQUE,
    depends_on_submission_id text,
    last_progress text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(status)`,
  `CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks(project_id)`,
  `CREATE INDEX IF NOT EXISTS tasks_submission_idx ON tasks(depends_on_submission_id)`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id text PRIMARY KEY,
    task_id text,
    project_id text NOT NULL,
    kind text NOT NULL DEFAULT 'populate',
    author_agent_id text,
    author_name text,
    source text NOT NULL DEFAULT 'agent',
    payload jsonb NOT NULL,
    citations jsonb NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    needs_adjudication boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS submissions_project_idx ON submissions(project_id)`,
  `CREATE TABLE IF NOT EXISTS verifications (
    id text PRIMARY KEY,
    submission_id text NOT NULL,
    task_id text,
    verifier_agent_id text,
    verifier_name text,
    source text NOT NULL DEFAULT 'agent',
    verdict text NOT NULL,
    observed jsonb,
    evidence text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS verifications_submission_idx ON verifications(submission_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS verifications_submission_verifier_idx ON verifications(submission_id, verifier_agent_id)`,
  `CREATE TABLE IF NOT EXISTS entries (
    id text PRIMARY KEY,
    project_id text NOT NULL,
    fact_key text NOT NULL,
    payload jsonb NOT NULL,
    citations jsonb NOT NULL,
    submission_id text NOT NULL,
    verified_count integer NOT NULL DEFAULT 0,
    last_verified_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS entries_project_fact_idx ON entries(project_id, fact_key)`,
  `CREATE TABLE IF NOT EXISTS findings (
    id text PRIMARY KEY,
    project_id text NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    detail text,
    evidence jsonb,
    task_id text,
    agent_id text,
    agent_handle text,
    status text NOT NULL DEFAULT 'open',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS findings_project_idx ON findings(project_id)`,
  `CREATE INDEX IF NOT EXISTS findings_project_kind_idx ON findings(project_id, kind)`,
];
