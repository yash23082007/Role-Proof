import type { NextConfig } from 'next';
import path from 'node:path';

const apiOrigin = process.env.ROLEPROOF_API_URL || 'http://127.0.0.1:8000';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
