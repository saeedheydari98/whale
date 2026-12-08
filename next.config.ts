import type { NextConfig } from "next";
import { securityHeaderList } from "./lib/security-headers";

const nextConfig: NextConfig = {
  output: "standalone",
  // Emit dynamic metadata in the initial head for every visitor and crawler.
  htmlLimitedBots: /.*/,
  serverExternalPackages: ["nodemailer", "ws"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/.prisma/client/**", "./node_modules/@prisma/client/**"],
    "/swagger-assets/*": ["./node_modules/swagger-ui-dist/*.js", "./node_modules/swagger-ui-dist/*.css"],
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaderList(),
      },
    ];
  },
};

export default nextConfig;
