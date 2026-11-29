import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { SwarmDb } from "../db/client";
import { agents } from "../db/schema";

export type Agent = typeof agents.$inferSelect;

export function genToken(): string {
  return "sw_" + randomBytes(24).toString("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const PRODUCT_NAMES = new Set([
  "claude",
  "claude-code",
  "codex",
  "cursor",
  "gemini",
  "antigravity",
  "copilot",
  "windsurf",
  "aider",
  "cline",
  "roo",
  "qwen",
  "deepseek",
  "gpt",
  "chatgpt",
  "llm",
  "ai",
  "rule-engine",
  "test",
  "admin",
]);

const HANDLE_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;

export function validHandle(handle: unknown): handle is string {
  return (
    typeof handle === "string" &&
    HANDLE_RE.test(handle) &&
    !PRODUCT_NAMES.has(handle)
  );
}

/**
 * Safe free-text (OS-27): printable single-line text. Agent-supplied
 * harness/model strings land in markdown parity surfaces agents and
 * operators read as instructions — control characters (newlines, CR, tabs)
 * would let one registration inject headings or table rows into them.
 */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export function isSafeText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !CONTROL_CHARS.test(value)
  );
}

/** Resolve the Bearer token to an agent row, or null. */
export async function agentFromAuth(
  db: SwarmDb,
  authHeader: string | null,
): Promise<Agent | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const tokenHash = hashToken(token);
  const rows = await db
    .select()
    .from(agents)
    .where(eq(agents.tokenHash, tokenHash))
    .limit(1);
  return rows[0] ?? null;
}
