import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { repo, usdcDesk } from './shared';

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
      {
        type: 'menu',
        text: 'Try it live',
        items: [
          { text: 'Cash out to a bank', description: 'Watch the desk do it, or use a passkey wallet. No XLM.', url: '/demo/wallet', external: true },
          { text: 'Agent playground', description: 'Give an AI agent a payment task and watch each transaction.', url: '/#agent' },
          { text: 'Rob the desk', description: 'A practice vault with its real key published. Try to empty it.', url: '/rob', external: true },
          { text: 'Operator desk', description: 'What an anchor’s staff sees: books, approvals, alarms.', url: '/desk/practice', external: true },
          { text: 'USDC from another chain', description: 'Circle CCTP from Arc, Base or Ethereum to a bank.', url: `${usdcDesk}/demo/cctp`, external: true },
        ],
      },
      {
        type: 'menu',
        text: 'Build',
        items: [
          { text: 'Run a desk', description: 'npx kassa-kit start', url: '/docs/server' },
          { text: 'Client', description: 'kassa-kit/client for wallets and apps', url: '/docs/client' },
          { text: 'Agent tools', description: 'MCP over a URL or stdio, for any agent', url: '/docs/agent' },
          { text: 'Move from Anchor Platform', description: 'Keep your business server', url: '/docs/anchor-platform' },
          { text: 'Proof', description: 'Every claim with its transaction', url: '/docs/proof' },
        ],
      },
      { type: 'button', text: 'Get started', url: '/docs/quickstart', secondary: true },
    ],
  };
}
