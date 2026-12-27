export const appName = 'Kassa';
export const docsRoute = '/docs';

export const gitConfig = { user: 'Alike001', repo: 'kassa', branch: 'main' };
export const repo = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
export const npm = 'https://www.npmjs.com/package/kassa-kit';

/** The live desks. The site is served by the practice desk, so its own links are relative. */
export const usdcDesk = 'https://usdc.kassa.iamalikex.tech';
/** A transaction opens the desk's own receipt, read from Stellar: it works when explorers lag or are down. */
export const tx = (hash: string, desk = '') => `${desk}/tx/${hash}`;
export const contract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
export const account = (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`;
export const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`;
