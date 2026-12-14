import type { NextConfig } from "next";

// The GitHub Pages workflow (.github/workflows/pages.yml) sets PAGES_BASE_PATH, e.g. "/mesh-studio":
// it builds a static export served under that path. Without it the build is the usual server one.
const basePath = process.env.PAGES_BASE_PATH;

const nextConfig: NextConfig =
  basePath === undefined
    ? {}
    : { output: "export", basePath, env: { NEXT_PUBLIC_BASE_PATH: basePath } };

export default nextConfig;
