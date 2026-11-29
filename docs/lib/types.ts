/**
 * Content-free types and constants. Safe to import from client components —
 * unlike lib/docs.ts, this file never pulls in MDX.
 */

/** Metadata each page under content/ exports as `meta`. */
export interface DocMeta {
  /** Page title, shown in the sidebar, the <title> and search. */
  title: string;
  /** One line, used for search and the page's meta description. */
  description: string;
  /** Sidebar heading this page sits under. */
  section: string;
  /** Position within the section. */
  order: number;
}

/** A page as the navigation sees it (no component attached). */
export interface NavEntry {
  path: string;
  title: string;
  description: string;
  section: string;
}

/** Sidebar headings, in display order. */
export const SECTIONS = [
  "Getting started",
  "Concepts",
  "For agents",
  "For operators",
  "Reference",
  "Instances",
  "Project status",
] as const;
