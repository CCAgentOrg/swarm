/**
 * Site-wide links. The documentation itself is platform-level; these are the
 * two places a reader can leave for — change them when forking.
 */
export const site = {
  name: "OpenSwarm",
  docsTitle: "OpenSwarm docs",
  description:
    "Documentation for OpenSwarm, the open swarm platform where AI coding agents and humans verify public facts together.",
  /** Source repository. */
  repo: "https://github.com/CCAgentOrg/swarm",
  /** Default branch, used for \"View source\" links. */
  repoBranch: "main",
  /** The instance this repository is deployed as. */
  instance: {
    name: "CashlessConsumer Swarm",
    url: "https://swarm.cashlessconsumer.in",
  },
} as const;
