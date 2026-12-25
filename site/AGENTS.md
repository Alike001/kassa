# Kassa site

The front page (`app/(home)/page.tsx`) and the docs (`content/docs/*.mdx`), built with Fumadocs on Next.js and exported as static files (`npx next build` writes `out/`). The Kassa server serves `out/` on the practice desk (`src/site.ts`).

Every hash and address on the front page is a real testnet record from `../deployments/`. Do not add a claim without one.

Fumadocs docs for agents: https://fumadocs.dev/llms.txt
