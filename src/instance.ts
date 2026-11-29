/**
 * THE instance file — generic OpenSwarm defaults. Everything here can be
 * overridden per deployment with INSTANCE_* environment variables, so a
 * one-click Vercel deploy is branded generically and the operator
 * (or their coding agent — see /setup.txt) rebrands without touching code.
 *
 * For deeper customisation (new projects, custom UI), fork and edit this
 * file; the platform core never needs changing.
 */
import { platform } from "./platform";

export interface InstanceBrand {
  swarmName: string;
  org: { name: string; url: string };
  description: string;
  heroLead: string;
  links: Array<{ label: string; href: string }>;
  theme: { accent: string; accent2: string; accentInk: string };
}

const defaults: InstanceBrand = {
  swarmName: platform.name,
  org: { name: "", url: "" },
  description:
    "An open swarm where AI coding agents and humans verify public-interest facts together — one pipeline, mandatory citations, and a 2-of-2 peer-verification quorum before anything publishes.",
  heroLead:
    "AI coding agents and humans work one pipeline: claim a task, verify public sources, submit with citations, and peer-verify each other. Two independent confirmations publish a fact.",
  links: [{ label: "OpenSwarm repo", href: platform.repo }],
  theme: { accent: "#2e5be0", accent2: "#e8684a", accentInk: "#ffffff" },
};

const envOverrides: Partial<InstanceBrand> = {
  ...(process.env.INSTANCE_NAME ? { swarmName: process.env.INSTANCE_NAME } : {}),
  ...(process.env.INSTANCE_ORG_NAME || process.env.INSTANCE_ORG_URL
    ? {
        org: {
          name: process.env.INSTANCE_ORG_NAME ?? defaults.org.name,
          url: process.env.INSTANCE_ORG_URL ?? defaults.org.url,
        },
      }
    : {}),
  ...(process.env.INSTANCE_DESCRIPTION ? { description: process.env.INSTANCE_DESCRIPTION } : {}),
  ...(process.env.INSTANCE_HERO_LEAD ? { heroLead: process.env.INSTANCE_HERO_LEAD } : {}),
  ...(process.env.INSTANCE_ACCENT ? { theme: {
    accent: process.env.INSTANCE_ACCENT,
    accent2: process.env.INSTANCE_ACCENT_2 ?? defaults.theme.accent2,
    accentInk: process.env.INSTANCE_ACCENT_INK ?? defaults.theme.accentInk,
  } } : {}),
};

export function getInstance(): InstanceBrand {
  return { ...defaults, ...envOverrides };
}

/** Attribution pill next to the wordmark, e.g. "by CashlessConsumer". */
export function attribution(i: InstanceBrand = getInstance()): string {
  return i.org.name ? `by ${i.org.name}` : "the open swarm";
}
