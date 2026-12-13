import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Database drivers run as plain Node packages, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg", "unpdf"],
  // The SQL migrations are read at runtime, so ship them with the server build.
  outputFileTracingIncludes: { "/api/**": ["./drizzle/**/*"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
