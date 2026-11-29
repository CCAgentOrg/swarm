import { randomUUID } from "node:crypto";
import { and, eq, sql, desc } from "drizzle-orm";
import type { SwarmDb } from "../../db/client";
import { entries, agents, submissions, tasks } from "../../db/schema";
import type { ProjectModule, SeedResult } from "../../core/projects";
import { compare, type Comparator } from "../../core/comparators";
import { c1Banks, C1_DDL } from "./tables";
import { C1_BANKS, C1_LEGACY, C1_BASE_URL } from "./banks";

export const C1_SLUG = "card-blocks";

/** Channels a submission may report; the 5 count toward the bank score. */
export const C1_CHANNELS = ["tollFree", "rmn", "email", "website", "app"] as const;
export const C1_CARD_TYPES = ["credit", "debit", "atm_cum_debit"] as const;

const methodProps = {
  tollFree: { type: "string", maxLength: 80 },
  rmn: { type: "string", maxLength: 200 },
  email: { type: "string", maxLength: 120 },
  website: { type: "string", pattern: "^https?://", maxLength: 300 },
  app: { type: "string", maxLength: 80 },
  notes: { type: "string", maxLength: 500 },
} as const;

/** Submission payload: one fact = how to block one card type at one bank. */
export const c1SubmissionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["bankId", "country", "cardType", "methods"],
  properties: {
    bankId: { type: "string", pattern: "^[a-z0-9_]{2,40}$" },
    country: { type: "string", pattern: "^[A-Z]{2}$" },
    cardType: { type: "string", enum: [...C1_CARD_TYPES] },
    methods: {
      type: "object",
      additionalProperties: false,
      minProperties: 1,
      properties: { ...methodProps },
    },
  },
} as const;

/**
 * How strictly a verifier's re-extraction must agree, per payload field.
 * notes is free text — never fails agreement. website links agree on
 * origin+path (query strings churn).
 */
export const c1Comparators: Record<string, Comparator> = {
  bankId: "exact",
  country: "exact",
  cardType: "exact",
  methods: "exact", // methods compared channel-by-channel below
};

function identityKey(payload: Record<string, unknown>): string {
  const { country, bankId, cardType } = payload as {
    country: string;
    bankId: string;
    cardType: string;
  };
  return `${country}:${bankId}:${cardType}`;
}

/** Channel-level agreement for C1's nested methods map. */
export function c1MethodsAgree(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): { ok: boolean; field?: string } {
  for (const ch of [...C1_CHANNELS, "notes"]) {
    const av = a?.[ch];
    const bv = b?.[ch];
    const present = (v: unknown) => typeof v === "string" && v.trim().length > 0;
    if (!present(av) && !present(bv)) continue;
    if (ch === "notes") continue; // free text: never fails
    const comparator: Comparator = ch === "website" ? "url-origin" : "normalized";
    if (!present(av) !== !present(bv)) return { ok: false, field: `methods.${ch}` };
    if (!compare(comparator, av, bv)) return { ok: false, field: `methods.${ch}` };
  }
  return { ok: true };
}

/** Full payload agreement: identity fields exact, methods channel-by-channel. */
function c1PayloadAgrees(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): { ok: boolean; field?: string } {
  for (const field of ["bankId", "country", "cardType"]) {
    if (compare("exact", a[field], b[field]) === false) return { ok: false, field };
  }
  return c1MethodsAgree(
    (a.methods ?? {}) as Record<string, unknown>,
    (b.methods ?? {}) as Record<string, unknown>,
  );
}

/**
 * Registry membership (OS-14): only bank × country × card-type combinations
 * the project actually covers may enter the ledger. Shape validation alone
 * let `IN:ghostbank:credit` publish.
 */
function c1ValidateSubmission(payload: Record<string, unknown>) {
  const { bankId, country, cardType } = payload as {
    bankId: string;
    country: string;
    cardType: string;
  };
  const bank = C1_BANKS.find((b) => b.id === bankId);
  if (!bank) {
    return { ok: false as const, error: `unknown bankId "${bankId}" — the project registry does not list it` };
  }
  if (bank.country !== country) {
    return { ok: false as const, error: `bank ${bankId} is registered under country ${bank.country}, not ${country}` };
  }
  if (!bank.cardTypes.includes(cardType)) {
    return { ok: false as const, error: `bank ${bankId} does not list card type ${cardType}` };
  }
  return { ok: true as const };
}

/**
 * Task-target binding (OS-13): a populate submission must address the fact
 * its task asked for. Without this, a task for one bank accepted a payload
 * for another and published under the wrong key.
 */
function c1BindSubmission(taskPayload: unknown, payload: Record<string, unknown>) {
  const target = (taskPayload ?? {}) as Record<string, unknown>;
  for (const field of ["bankId", "country", "cardType"] as const) {
    if (target[field] !== undefined && compare("exact", target[field], payload[field]) === false) {
      return {
        ok: false as const,
        error: `submission ${field} does not match the task target (${String(target[field])})`,
      };
    }
  }
  return { ok: true as const };
}

export const c1Module: ProjectModule = {
  slug: C1_SLUG,
  code: "C1",
  name: "Card Block Details",
  description:
    "Populate and continuously verify how to block a card at every bank — toll-free numbers, SMS formats, emails, web links — with peer-verified citations from public bank pages.",
  goalFindings: [
    {
      title:
        "Every covered bank × card type has swarm-verified block methods for each channel the bank publishes",
      detail:
        "The intended end state: for each bank and card type in the registry, the toll-free / RMN / email / website / app channels the bank itself publishes are transcribed with citations. Channels the bank does not publish are omitted, never invented.",
    },
    {
      title: "Published methods stay re-verifiable from the bank's own pages",
      detail:
        "Each published method should survive an independent re-extraction from the bank's public pages. Drift — changed numbers, retired links — is expected to surface as respawned tasks and refreshed ledger entries.",
    },
    {
      title: "No fact depends on a login-walled or unofficial source",
      detail:
        "Everything published should be establishable from public pages the rubric allows; emergent findings are expected to record the cases where only aggregators carry a method, so the gap is visible.",
    },
  ],
  submissionSchema: c1SubmissionSchema,
  verifySchema: c1SubmissionSchema,
  comparators: c1Comparators,
  payloadAgrees: c1PayloadAgrees,
  bindSubmission: c1BindSubmission,
  validateSubmission: c1ValidateSubmission,
  identityKey,
  citationsRequired: 1,
  rubric: [
    "Cite the exact public page (bank FAQ, card-control doc, contact page) that states each method",
    "Transcribe numbers and SMS formats exactly as published — formatting differences are tolerated by the comparators, wrong digits are not",
    "One fact per submission: one bank × one card type, all channels you found in that payload",
    "If a channel is not published for that bank/card type, omit it — never invent a number",
    "Prefer the bank's own domain over third-party aggregators when both exist",
  ],
  dos: [
    "Fetch public bank pages only: FAQs, card-control docs, official contact pages",
    "Cite the exact URL where each method is stated",
    "Re-extract independently when verifying — no rubber stamps",
    "Use neutral, factual wording everywhere",
  ],
  donts: [
    "No login-walled or CAPTCHA-protected sources",
    "No personal data: employee names, relationship-manager numbers, internal extensions",
    "No accusations or speculation about why a channel is blocked",
    "No aggressive retries against a source that returned 403/429 — release the task",
  ],
  ddl: C1_DDL,
  seed: seedC1,
  scoreSummary: computeBankScores,
};

/* ------------------------------------------------------------------ */
/* Seeder (idempotent)                                                 */
/* ------------------------------------------------------------------ */

async function seedC1(db: SwarmDb): Promise<SeedResult> {
  // 1. bank registry
  for (const b of C1_BANKS) {
    await db
      .insert(c1Banks)
      .values({
        id: b.id,
        name: b.name,
        country: b.country,
        ifscPrefix: b.ifscPrefix,
        cardTypes: b.cardTypes,
        source: "seed",
      })
      .onConflictDoNothing();
  }

  // 2. populate tasks for every (bank, cardType) — unless one exists already
  let tasksCreated = 0;
  for (const b of C1_BANKS) {
    for (const cardType of b.cardTypes) {
      const key = `seed:c1:populate:${b.id}:${cardType}`;
      const inserted = await db
        .insert(tasks)
        .values({
          id: randomUUID(),
          projectId: C1_SLUG,
          kind: "populate",
          payload: { bankId: b.id, country: b.country, cardType },
          idempotencyKey: key,
        })
        .onConflictDoNothing()
        .returning();
      tasksCreated += inserted.length;
    }
  }

  // 3. legacy baseline from card-block-api -> pending submissions + verify
  //    tasks, so the swarm's first job is to re-verify what we already had
  const legacyAgentId = await ensureLegacyAgent(db);
  let submissionsCreated = 0;
  for (const fact of C1_LEGACY) {
    const factKey = identityKey({
      country: fact.country,
      bankId: fact.bankId,
      cardType: fact.cardType,
    });
    // skip if this legacy fact has already been imported (pending or published)
    const legacyKey = `seed:c1:legacy:${factKey}`;
    const already = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(eq(tasks.idempotencyKey, legacyKey))
      .limit(1);
    if (already.length > 0) continue;
    const published = await db
      .select({ id: entries.id })
      .from(entries)
      .where(and(eq(entries.projectId, C1_SLUG), eq(entries.factKey, factKey)))
      .limit(1);
    if (published.length > 0) continue; // superseded by the swarm already

    const taskId = randomUUID();
    const submissionId = randomUUID();
    await db.transaction(async (tx) => {
      await tx.insert(tasks).values({
        id: taskId,
        projectId: C1_SLUG,
        kind: "populate",
        payload: { bankId: fact.bankId, country: fact.country, cardType: fact.cardType },
        status: "done",
        agentId: legacyAgentId,
        idempotencyKey: legacyKey,
      });
      await tx.insert(submissions).values({
        id: submissionId,
        taskId,
        projectId: C1_SLUG,
        kind: "populate",
        authorAgentId: legacyAgentId,
        source: "legacy",
        payload: {
          bankId: fact.bankId,
          country: fact.country,
          cardType: fact.cardType,
          methods: fact.methods,
        },
        citations: [C1_BASE_URL],
        status: "pending",
      });
      for (let i = 0; i < 2; i++) {
        await tx.insert(tasks).values({
          id: randomUUID(),
          projectId: C1_SLUG,
          kind: "verify",
          payload: {
            submissionId,
            target: { bankId: fact.bankId, country: fact.country, cardType: fact.cardType },
            citations: [C1_BASE_URL],
          },
          dependsOnSubmissionId: submissionId,
        });
      }
    });
    submissionsCreated++;
  }

  return { tasksCreated, submissionsCreated, banks: C1_BANKS.length };
}

async function ensureLegacyAgent(db: SwarmDb): Promise<string> {
  const rows = await db.select().from(agents).where(eq(agents.handle, "legacy-import")).limit(1);
  if (rows[0]) return rows[0].id;
  const agentId = randomUUID();
  await db
    .insert(agents)
    .values({
      id: agentId,
      handle: "legacy-import",
      codingAgent: "card-block-api",
      model: "static-json",
      tokenHash: "legacy",
    })
    .onConflictDoNothing();
  return agentId;
}

/* ------------------------------------------------------------------ */
/* Derived public score: bank card-block score                         */
/* ------------------------------------------------------------------ */

export interface BankScore {
  bankId: string;
  name: string;
  country: string;
  published: number; // (cardType, channel) pairs with a verified method
  total: number; // cardTypes seeded * 5 channels
  score: number; // published / total, 0..1
  cardTypesCovered: number;
  lastVerifiedAt: string | null;
}

export async function computeBankScores(db: SwarmDb): Promise<BankScore[]> {
  const banks = await db.select().from(c1Banks);
  const c1Entries = await db.select().from(entries).where(eq(entries.projectId, C1_SLUG));

  const byBank = new Map<string, { published: number; cardTypes: Set<string>; last: Date | null }>();
  for (const e of c1Entries) {
    const [country, bankId, cardType] = e.factKey.split(":");
    void country;
    if (!byBank.has(bankId)) byBank.set(bankId, { published: 0, cardTypes: new Set(), last: null });
    const agg = byBank.get(bankId)!;
    agg.cardTypes.add(cardType);
    const methods = (e.payload as { methods?: Record<string, unknown> }).methods ?? {};
    for (const ch of C1_CHANNELS) {
      if (typeof methods[ch] === "string" && (methods[ch] as string).trim().length > 0) agg.published++;
    }
    if (!agg.last || e.lastVerifiedAt > agg.last) agg.last = e.lastVerifiedAt;
  }

  const scores: BankScore[] = banks.map((b) => {
    const agg = byBank.get(b.id);
    const total = b.cardTypes.length * C1_CHANNELS.length;
    const published = agg?.published ?? 0;
    return {
      bankId: b.id,
      name: b.name,
      country: b.country,
      published,
      total,
      score: total === 0 ? 0 : Math.min(1, published / total),
      cardTypesCovered: agg?.cardTypes.size ?? 0,
      lastVerifiedAt: agg?.last ? agg.last.toISOString() : null,
    };
  });
  scores.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scores;
}

/* ------------------------------------------------------------------ */
/* Reads used by pages + APIs                                          */
/* ------------------------------------------------------------------ */

export interface C1Entry {
  factKey: string;
  bankId: string;
  country: string;
  cardType: string;
  methods: Record<string, string>;
  citations: string[];
  verifiedCount: number;
  lastVerifiedAt: string;
}

export async function getBankEntries(db: SwarmDb, bankId: string): Promise<C1Entry[]> {
  const rows = await db
    .select()
    .from(entries)
    .where(and(eq(entries.projectId, C1_SLUG), sql`${entries.factKey} LIKE ${"%:" + bankId + ":%"}`));
  return rows.map((r) => {
    const [, country, cardType] = r.factKey.split(":");
    const payload = r.payload as { bankId: string; methods: Record<string, string> };
    return {
      factKey: r.factKey,
      bankId: payload.bankId ?? r.factKey.split(":")[1],
      country,
      cardType,
      methods: payload.methods ?? {},
      citations: r.citations,
      verifiedCount: r.verifiedCount,
      lastVerifiedAt: r.lastVerifiedAt.toISOString(),
    };
  });
}

export async function getAllC1Entries(db: SwarmDb): Promise<C1Entry[]> {
  const rows = await db
    .select()
    .from(entries)
    .where(eq(entries.projectId, C1_SLUG))
    .orderBy(desc(entries.lastVerifiedAt));
  return rows.map((r) => {
    const [, country, cardType] = r.factKey.split(":");
    const payload = r.payload as { bankId: string; methods: Record<string, string> };
    return {
      factKey: r.factKey,
      bankId: payload.bankId ?? r.factKey.split(":")[1],
      country,
      cardType,
      methods: payload.methods ?? {},
      citations: r.citations,
      verifiedCount: r.verifiedCount,
      lastVerifiedAt: r.lastVerifiedAt.toISOString(),
    };
  });
}
