import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  deploymentId: process.env.VERCEL_DEPLOYMENT_ID,
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
