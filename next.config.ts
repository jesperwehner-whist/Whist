import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  env: {
    // Vercel-variablerne er oprettet med små bogstaver; begge stavemåder accepteres.
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.next_public_supabase_url ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.next_public_supabase_publishable_key ??
      "",
    NEXT_PUBLIC_BYGGE_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? "lokal").slice(0, 7),
  },
  partialPrefetching: true,
  experimental: {
    // Excel-arket med hele historikken skal kunne uploades
    serverActions: { bodySizeLimit: "5mb" },
  },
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
