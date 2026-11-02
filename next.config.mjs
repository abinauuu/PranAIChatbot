import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// #region agent log
try {
  fs.mkdirSync(path.join(__dirname, '.cursor'), { recursive: true });
  fs.appendFileSync(
    path.join(__dirname, '.cursor', 'debug-fbb9ca.log'),
    `${JSON.stringify({
      sessionId: 'fbb9ca',
      runId: 'post-fix',
      hypothesisId: 'H1',
      location: 'next.config.mjs:load',
      message: 'next config evaluated',
      data: {
        cwd: process.cwd(),
        nextProjectDir: __dirname,
        parentOfProject: path.dirname(__dirname),
        turbopackRootPinned: false,
      },
      timestamp: Date.now(),
    })}\n`
  );
} catch {
  // ignore
}
// #endregion

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Avoid `turbopack.root: __dirname`: it can make Tailwind v4 `@import "tailwindcss"` resolve from the parent folder (no `node_modules` there), then walk up to `~/package.json` and fail.
  reactCompiler: true,
  serverExternalPackages: [
    'llamaindex',
    'neo4j-driver',
    'pdf2json',
    'pdfjs-dist',
    // Avoid bundling a stale Prisma schema into .next (fixes Unknown argument specialtySlug after migrate/generate).
    '@prisma/client',
    '@prisma/adapter-pg',
  ],
  async headers() {
    const isProd = process.env.NODE_ENV === 'production';
    const base = [
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
      },
    ];
    if (isProd) {
      base.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      });
    }
    return [{ source: '/:path*', headers: base }];
  },
};
export default nextConfig;
