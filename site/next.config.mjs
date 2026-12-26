import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** The site is exported as static files and served by Kassa itself (see src/site.ts). */
/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
  // The repo root, so the docs can use kassa-kit/react from ../src (see components/react-quote.tsx).
  turbopack: { root: new URL('..', import.meta.url).pathname },
};

export default withMDX(config);
