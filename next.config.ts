import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";
const config: NextConfig = {
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  turbopack: { root: dirname(fileURLToPath(import.meta.url)) },
  devIndicators: false,
  distDir: process.env.DASHBOARD_DIST_DIR ?? ".next",
  transpilePackages: [
    "@retail/api-client",
    "@retail/types",
    "@retail/theme",
    "@retail/business-config",
    "@retail/validation",
    "@retail/utils",
  ],
};
export default config;
