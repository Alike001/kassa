import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { NavMenus } from '@/components/nav-menu';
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
      { type: 'custom', children: <NavMenus /> },
      { type: 'button', text: 'Get started', url: '/docs/quickstart', secondary: true },
    ],
  };
}
