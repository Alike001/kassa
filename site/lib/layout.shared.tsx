import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { repo } from './shared';

export function Logo() {
  return (
    <span className="k-logo">
      <span className="k-mark" aria-hidden>K</span>
      kassa
    </span>
  );
}

export function baseOptions(): BaseLayoutProps {
  return {
    nav: { title: <Logo />, url: '/' },
    githubUrl: repo,
    links: [
      { text: 'Docs', url: '/docs', active: 'nested-url' },
      { text: 'Client', url: '/docs/client' },
      { text: 'Agent', url: '/docs/agent' },
      { text: 'Try it', url: '/demo/wallet', external: true },
    ],
  };
}
