import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.135"],
  // /sleep-data reads these with fs when the owner picks the JSON source, so they must be traced
  // into its serverless function on Vercel.
  outputFileTracingIncludes: {
    "/sleep-data": ["./data/monthlySleepRecords/**"],
  },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/sleep-data",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
