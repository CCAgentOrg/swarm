import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (WASM) and postgres-js must not be bundled by the server build
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
};

export default nextConfig;
