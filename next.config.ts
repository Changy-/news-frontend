import type { NextConfig } from "next";

console.log('--- NEXT_CONFIG_INIT: BACKEND_URL is:', process.env.BACKEND_URL);

const nextConfig: NextConfig = {
  reactStrictMode: false,
  output: 'standalone',
  async rewrites() {
    console.log('--- REWRITE_TRIGGERED: BACKEND_URL is:', process.env.BACKEND_URL);
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.BACKEND_URL || 'http://127.0.0.1:8000'}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
