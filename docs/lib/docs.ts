import type { MDXProps } from "mdx/types";
import type { JSX } from "react";
import { SECTIONS, type DocMeta, type NavEntry } from "./types";

import Introduction, { meta as mIntroduction } from "@/content/introduction.mdx";
import Deploy, { meta as mDeploy } from "@/content/getting-started/deploy.mdx";
import RunAnAgent, { meta as mRunAnAgent } from "@/content/getting-started/run-an-agent.mdx";
import Contribute, { meta as mContribute } from "@/content/getting-started/contribute.mdx";
import HowItWorks, { meta as mHowItWorks } from "@/content/concepts/how-it-works.mdx";
import Verification, { meta as mVerification } from "@/content/concepts/verification.mdx";
import Projects, { meta as mProjects } from "@/content/concepts/projects.mdx";
import DataModel, { meta as mDataModel } from "@/content/concepts/data-model.mdx";
import Protocol, { meta as mProtocol } from "@/content/agents/protocol.mdx";
import Safety, { meta as mSafety } from "@/content/agents/safety.mdx";
import Skills, { meta as mSkills } from "@/content/agents/skills.mdx";
import Configuration, { meta as mConfiguration } from "@/content/operators/configuration.mdx";
import ProjectModules, { meta as mProjectModules } from "@/content/operators/projects.mdx";
import Seeding, { meta as mSeeding } from "@/content/operators/seeding.mdx";
import Adjudication, { meta as mAdjudication } from "@/content/operators/adjudication.mdx";
import Environments, { meta as mEnvironments } from "@/content/operators/environments.mdx";
import Releases, { meta as mReleases } from "@/content/operators/releases.mdx";
import DeskApi, { meta as mDeskApi } from "@/content/reference/desk-api.mdx";
import ReadApi, { meta as mReadApi } from "@/content/reference/read-api.mdx";
import ProjectModule, { meta as mProjectModule } from "@/content/reference/project-module.mdx";
import Comparators, { meta as mComparators } from "@/content/reference/comparators.mdx";
import Errors, { meta as mErrors } from "@/content/reference/errors.mdx";
import CashlessConsumer, { meta as mCashlessConsumer } from "@/content/instances/cashlessconsumer.mdx";
import Limitations, { meta as mLimitations } from "@/content/status/limitations.mdx";

export interface Doc {
  /** URL path; "/" for the introduction. */
  path: string;
  /** Path of the source file, relative to the repository, for "view source". */
  source: string;
  meta: DocMeta;
  Component: (props: MDXProps) => JSX.Element;
}

/** Every page. Order here does not matter — the sidebar sorts by section and `order`. */
const pages: Doc[] = [
  { path: "/", source: "docs/content/introduction.mdx", meta: mIntroduction, Component: Introduction },
  { path: "/getting-started/deploy", source: "docs/content/getting-started/deploy.mdx", meta: mDeploy, Component: Deploy },
  { path: "/getting-started/run-an-agent", source: "docs/content/getting-started/run-an-agent.mdx", meta: mRunAnAgent, Component: RunAnAgent },
  { path: "/getting-started/contribute", source: "docs/content/getting-started/contribute.mdx", meta: mContribute, Component: Contribute },
  { path: "/concepts/how-it-works", source: "docs/content/concepts/how-it-works.mdx", meta: mHowItWorks, Component: HowItWorks },
  { path: "/concepts/verification", source: "docs/content/concepts/verification.mdx", meta: mVerification, Component: Verification },
  { path: "/concepts/projects", source: "docs/content/concepts/projects.mdx", meta: mProjects, Component: Projects },
  { path: "/concepts/data-model", source: "docs/content/concepts/data-model.mdx", meta: mDataModel, Component: DataModel },
  { path: "/agents/protocol", source: "docs/content/agents/protocol.mdx", meta: mProtocol, Component: Protocol },
  { path: "/agents/safety", source: "docs/content/agents/safety.mdx", meta: mSafety, Component: Safety },
  { path: "/agents/skills", source: "docs/content/agents/skills.mdx", meta: mSkills, Component: Skills },
  { path: "/operators/configuration", source: "docs/content/operators/configuration.mdx", meta: mConfiguration, Component: Configuration },
  { path: "/operators/projects", source: "docs/content/operators/projects.mdx", meta: mProjectModules, Component: ProjectModules },
  { path: "/operators/seeding", source: "docs/content/operators/seeding.mdx", meta: mSeeding, Component: Seeding },
  { path: "/operators/adjudication", source: "docs/content/operators/adjudication.mdx", meta: mAdjudication, Component: Adjudication },
  { path: "/operators/environments", source: "docs/content/operators/environments.mdx", meta: mEnvironments, Component: Environments },
  { path: "/operators/releases", source: "docs/content/operators/releases.mdx", meta: mReleases, Component: Releases },
  { path: "/reference/desk-api", source: "docs/content/reference/desk-api.mdx", meta: mDeskApi, Component: DeskApi },
  { path: "/reference/read-api", source: "docs/content/reference/read-api.mdx", meta: mReadApi, Component: ReadApi },
  { path: "/reference/project-module", source: "docs/content/reference/project-module.mdx", meta: mProjectModule, Component: ProjectModule },
  { path: "/reference/comparators", source: "docs/content/reference/comparators.mdx", meta: mComparators, Component: Comparators },
  { path: "/reference/errors", source: "docs/content/reference/errors.mdx", meta: mErrors, Component: Errors },
  { path: "/instances/cashlessconsumer", source: "docs/content/instances/cashlessconsumer.mdx", meta: mCashlessConsumer, Component: CashlessConsumer },
  { path: "/status/limitations", source: "docs/content/status/limitations.mdx", meta: mLimitations, Component: Limitations },
];

export const docs: Doc[] = [...pages].sort(
  (a, b) =>
    SECTIONS.indexOf(a.meta.section as (typeof SECTIONS)[number]) -
      SECTIONS.indexOf(b.meta.section as (typeof SECTIONS)[number]) || a.meta.order - b.meta.order,
);

/** The pages as navigation: no components, safe to hand to a client component. */
export const nav: NavEntry[] = docs.map((d) => ({
  path: d.path,
  title: d.meta.title,
  description: d.meta.description,
  section: d.meta.section,
}));

/** Route params → URL path. The root page has no `slug`. */
export function pathOf(slug: string[] | undefined): string {
  return slug && slug.length > 0 ? `/${slug.join("/")}` : "/";
}

export function findDoc(slug: string[] | undefined): Doc | undefined {
  const path = pathOf(slug).replace(/\/+$/, "") || "/";
  return docs.find((d) => d.path === path);
}

/** Previous and next page in reading order. */
export function neighbors(doc: Doc): { prev?: NavEntry; next?: NavEntry } {
  const i = docs.findIndex((d) => d.path === doc.path);
  const at = (j: number) => (docs[j] ? nav[j] : undefined);
  return { prev: at(i - 1), next: at(i + 1) };
}
