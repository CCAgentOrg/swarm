/**
 * Type surface for the MDX pages under content/.
 *
 * This file must remain a global script (no top-level import or export): a
 * wildcard module declaration only merges with the one @types/mdx ships when
 * it is declared at global scope. The default export is left to @types/mdx.
 */
declare module "*.mdx" {
  /** Page metadata. Every page under content/ exports this next to its body. */
  export const meta: import("./lib/types").DocMeta;
}
