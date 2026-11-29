/**
 * Rendering guards for the markdown parity surfaces (/api/md/*). Agent- and
 * human-supplied strings are untrusted (OS-27): without escaping, a newline
 * or pipe in a harness/model string rewrites table rows, and a leading # or
 * > fabricates headings — text an operator's own agent reads as setup
 * instructions.
 */

/**
 * One safe inline markdown cell: control characters flattened to spaces
 * (single line), pipes escaped so table structure survives, and block
 * markers (heading, quote, list, fence) neutralized at the start.
 */
export function mdCell(value: unknown): string {
  const s = typeof value === "string" ? value : String(value ?? "");
  const flat = s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  const escaped = flat.replace(/\|/g, "\\|");
  // never let a cell open a heading, quote, list item or code fence
  return escaped.replace(/^([#>]{1,6}\s?|[-*+]\s+|`{3,})/, "\\$1");
}
