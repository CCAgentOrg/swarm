/**
 * Checks the exported site in ./out: every internal link in every HTML file
 * must resolve to a page that was actually exported. Run after `npm run build`.
 *
 *   node scripts/check-links.mjs
 *
 * Exits non-zero and lists the broken links if any are found.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out", import.meta.url));

async function htmlFiles(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const full = join(dir, name);
    if ((await stat(full)).isDirectory()) out.push(...(await htmlFiles(full)));
    else if (name.endsWith(".html")) out.push(full);
  }
  return out;
}

/** The file a static host would serve for an internal path. */
function targetFile(path) {
  const clean = path.split(/[?#]/)[0];
  if (clean.endsWith("/")) return join(root, clean, "index.html");
  return clean.endsWith(".html") ? join(root, clean) : join(root, clean, "index.html");
}

async function exists(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

const files = await htmlFiles(root);
let checked = 0;
const broken = [];

for (const file of files) {
  const html = await readFile(file, "utf8");
  for (const [, raw] of html.matchAll(/href="([^"]*)"/g)) {
    const href = raw.replaceAll("&amp;", "&");
    // Leave alone: external links, build assets, in-page anchors, non-http schemes.
    if (/^(https?:)?\/\//.test(href) || href.startsWith("/_next/") || href.startsWith("#")) continue;
    if (!/^(\/|\.\/)/.test(href)) continue;
    checked++;
    if (!(await exists(targetFile(href)))) broken.push(`${file.slice(root.length)} -> ${href}`);
  }
}

console.log(`checked ${checked} internal link${checked === 1 ? "" : "s"} across ${files.length} pages`);
if (broken.length > 0) {
  console.error(`\n${broken.length} broken:\n  ${broken.join("\n  ")}`);
  process.exit(1);
}
