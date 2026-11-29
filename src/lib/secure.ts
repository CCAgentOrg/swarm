import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time token comparison (OS-07). Both sides are SHA-256 digested
 * first so the comparison never leaks length or prefix information, and
 * short/missing inputs fail closed.
 */
export function safeTokenEqual(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!provided || !expected) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
