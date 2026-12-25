import type { Metadata } from 'next';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { Geist, Geist_Mono } from 'next/font/google';
import StaticSearchDialog from '@/components/search';
import './global.css';

const sans = Geist({ subsets: ['latin'], variable: '--font-sans' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: { default: 'Kassa: the anchor kit for Stellar', template: '%s | Kassa' },
  description: 'Open-source kit for running a Stellar anchor: a server that swaps bank money and Stellar tokens, a client for wallets and apps, and tools for AI agents.',
  icons: { icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="%23fdda24"/><text x="16" y="23" font-family="Arial" font-weight="700" font-size="20" text-anchor="middle" fill="%23211711">K</text></svg>' },
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <RootProvider search={{ SearchDialog: StaticSearchDialog }}>{children}</RootProvider>
      </body>
    </html>
  );
}
