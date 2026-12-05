import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // next dev tidak boleh menulisi AGENTS.md milik repo ini.
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["sequelize", "pg", "pg-hstore"],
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
