import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@academy/i18n", "@academy/design-tokens"],
  poweredByHeader: false,
};

export default nextConfig;
