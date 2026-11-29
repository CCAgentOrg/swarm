import type { NextConfig } from "next";
import createMDX from "@next/mdx";

/**
 * The documentation site is a separate app: fully static, deployable anywhere
 * that can serve files. `output: "export"` writes it to ./out on `next build`.
 */
const nextConfig: NextConfig = {
  output: "export",
  // Emit /page/index.html rather than /page.html, so the output is served
  // correctly by any static file server without rewrite rules.
  trailingSlash: true,
  // No server at runtime, so no image optimisation service either.
  images: { unoptimized: true },
  turbopack: {
    // This app has its own lockfile and dependencies. Without an explicit
    // root, Turbopack sees two lockfiles and picks the repository root — the
    // hub's — which is the wrong project to resolve and watch.
    root: __dirname,
  },
};

// Turbopack (the default bundler) cannot pass plugin functions to Rust, so
// remark/rehype plugins are named as strings.
const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
  },
});

export default withMDX(nextConfig);
