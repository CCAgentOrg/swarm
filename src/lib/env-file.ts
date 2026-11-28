import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Minimal .env loader for standalone scripts (tsx does not load .env.local
 * the way Next.js does). Sets only variables not already present in the
 * environment, so real env vars always win. Called at the top of scripts/
 * before anything touches process.env.
 */
export function loadEnvFile(path = ".env.local"): void {
  const full = resolve(process.cwd(), path);
  if (!existsSync(full)) return;
  const lines = readFileSync(full, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
