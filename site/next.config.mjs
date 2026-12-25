import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** The site is exported as static files and served by Kassa itself (see src/site.ts). */
/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
  turbopack: { root: import.meta.dirname },
};

export default withMDX(config);
