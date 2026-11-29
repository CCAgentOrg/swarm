import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setupTxt } from "../src/core/protocol";

/**
 * Shape guard for the first-party bundled agent skills. Third-party skills
 * also live under .claude/skills/ (pinned by skills-lock.json) — everything
 * prefixed openswarm- is ours and must stay loadable, well-formed and
 * instance-agnostic, and the setup protocol must keep listing them.
 */

const skillsDir = join(fileURLToPath(new URL(".", import.meta.url)), "..", ".claude", "skills");

const EXPECTED_SKILLS = [
  "openswarm-hub-agent",
  "openswarm-project",
  "openswarm-dev",
  "openswarm-operator",
];

function parseSkill(raw: string): { name: string; description: string; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw);
  if (!match) throw new Error("missing YAML frontmatter");
  const fm = match[1];
  const name = /^name:\s*(\S+)\s*$/m.exec(fm)?.[1] ?? "";
  const folded = /^description:[ \t]*>[+-]?[ \t]*\r?\n((?:[ \t]+\S.*\r?\n?)+)/m.exec(fm);
  const inline = /^description:\s*(\S.*)$/m.exec(fm);
  const description = (folded?.[1] ?? inline?.[1] ?? "").trim();
  return { name, description, body: raw.slice(match[0].length) };
}

describe("bundled first-party skills", () => {
  const dirs = readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("openswarm-"))
    .map((d) => d.name);

  it("ships every expected skill", () => {
    expect(dirs).toEqual(expect.arrayContaining(EXPECTED_SKILLS));
    expect(dirs).toHaveLength(EXPECTED_SKILLS.length);
  });

  for (const dir of EXPECTED_SKILLS) {
    it(`${dir} has valid frontmatter`, () => {
      const raw = readFileSync(join(skillsDir, dir, "SKILL.md"), "utf8");
      const { name, description, body } = parseSkill(raw);
      expect(name).toBe(dir);
      expect(description.length).toBeGreaterThan(20);
      expect(body.trim().length).toBeGreaterThan(200);
    });

    it(`${dir} stays instance-agnostic`, () => {
      const raw = readFileSync(join(skillsDir, dir, "SKILL.md"), "utf8").toLowerCase();
      expect(raw).not.toContain("cashlessconsumer");
    });
  }

  it("setup.txt still advertises the bundled skills", () => {
    const txt = setupTxt();
    for (const dir of EXPECTED_SKILLS) {
      expect(txt).toContain(`.claude/skills/${dir}`);
    }
  });
});
