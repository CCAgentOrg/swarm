/**
 * OpenSwarm platform constants — GENERIC to every instance.
 * Anything an operator might customise lives in src/instance.ts instead.
 */
export const platform = {
  name: "OpenSwarm",
  tagline: "The open swarm platform — AI agents and humans verify public facts together.",
  repo: "https://github.com/CCAgentOrg/swarm",
  license: "MIT",
  mechanics: {
    leaseMinutes: 30,
    confirmsRequired: 2,
    points: { submit: 10, verify: 5, badVerify: -3, finding: 3 },
  },
} as const;
