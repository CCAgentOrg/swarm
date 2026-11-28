/**
 * Field comparators used by the quorum engine to decide whether a verifier's
 * independent re-extraction agrees with the original submission. Project
 * modules declare, per payload field, how strict agreement must be.
 */
export type Comparator = "exact" | "normalized" | "url-origin" | "any";

function isUrl(v: unknown): v is string {
  return typeof v === "string" && /^https?:\/\//i.test(v);
}

function normalize(v: unknown): string {
  // Lowercase, strip everything non-alphanumeric, collapse: tolerant for
  // phone numbers ("1800-258-3838" vs "18002583838"), SMS templates and emails.
  return String(v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function compare(comparator: Comparator, a: unknown, b: unknown): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  switch (comparator) {
    case "exact":
      return JSON.stringify(a) === JSON.stringify(b);
    case "normalized":
      return normalize(a) === normalize(b) && normalize(a).length > 0;
    case "url-origin": {
      if (!isUrl(a) || !isUrl(b)) return normalize(a) === normalize(b);
      try {
        const ua = new URL(a);
        const ub = new URL(b);
        const path = (u: URL) => u.pathname.replace(/\/+$/, "").toLowerCase();
        return (
          ua.host.replace(/^www\./i, "") === ub.host.replace(/^www\./i, "") &&
          path(ua) === path(ub)
        );
      } catch {
        return false;
      }
    }
    case "any":
      return true;
    default:
      return false;
  }
}
