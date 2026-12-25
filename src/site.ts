// The front page and docs: a static export of site/ (Next.js + Fumadocs), served
// by the practice desk next to its API. A business's own desk does not serve it.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import type { Reply } from './http.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webp': 'image/webp',
};

export class Site {
  readonly root: string;
  constructor(root: string) { this.root = root; }

  /** The built site next to the code, if there is one. */
  static find(): Site | undefined {
    const root = process.env.KASSA_SITE ?? join(import.meta.dirname, '..', 'site', 'out');
    return existsSync(join(root, 'index.html')) ? new Site(root) : undefined;
  }

  /** The file for a URL path, or undefined. Never reads outside the site folder. */
  get(path: string): Reply | undefined {
    const clean = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, '');
    if (clean.startsWith('..')) return undefined;
    for (const candidate of clean ? [clean, `${clean}.html`, join(clean, 'index.html')] : ['index.html']) {
      const file = join(this.root, candidate);
      if (!file.startsWith(this.root + sep)) continue;
      if (!existsSync(file) || !statSync(file).isFile()) continue;
      const type = TYPES[extname(file)] ?? (candidate === join('api', 'search') ? 'application/json' : 'application/octet-stream');
      const immutable = candidate.startsWith(`_next${sep}static`);
      return { type, body: readFileSync(file), headers: { 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=60' } };
    }
    return undefined;
  }
}
