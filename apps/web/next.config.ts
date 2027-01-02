import type { NextConfig } from 'next';
import path from 'node:path';

const hosted = process.env.VERCEL === '1' && process.env.VERCEL_ENV !== 'development';
const configured = process.env.ROLEPROOF_API_URL?.trim();
if (hosted && !configured)
  throw new Error('Set ROLEPROOF_API_URL to the HTTPS origin of the RoleProof API in Vercel.');
const api = new URL(configured || 'http://127.0.0.1:8000');
if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password ||
    api.pathname !== '/' || api.search || api.hash)
  throw new Error('ROLEPROOF_API_URL must be an HTTP(S) origin without credentials or a path.');
if (hosted && (api.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname) ||
    [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].includes(api.host)))
  throw new Error('Use a separate, publicly reachable HTTPS API origin for ROLEPROOF_API_URL.');
if (hosted && process.env.NEXT_PUBLIC_SHARED_DEMO === 'true')
  throw new Error('Turn off NEXT_PUBLIC_SHARED_DEMO and use isolated browser history on Vercel.');

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  ...(hosted ? { env: { NEXT_PUBLIC_BROWSER_HISTORY: 'true' } } : {}),
  ...(process.env.ROLEPROOF_STANDALONE === 'true' ? { output: 'standalone' } : {}),
  outputFileTracingRoot: path.resolve(__dirname, '../..'),
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
          },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/checks/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: api.origin + '/api/:path*' }];
  },
};
export default nextConfig;
