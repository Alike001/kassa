// The live practice desks: one image, one per currency. The main desk also serves this site.
export interface DeskInfo { id: 'ng' | 'ke'; url: string; country: string; fiat: string; flag: string }

export const DESKS: DeskInfo[] = [
  { id: 'ng', url: 'https://kassa.iamalikex.tech', country: 'Nigeria', fiat: 'NGN', flag: '/marks/ng.svg' },
  { id: 'ke', url: 'https://kassa-kes.fly.dev', country: 'Kenya', fiat: 'KES', flag: '/marks/ke.svg' },
];

/** On localhost or the main desk, the Nigeria desk is this page's own server. */
export function deskUrl(d: DeskInfo): string {
  if (d.id === 'ng' && typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === 'kassa.iamalikex.tech')) return location.origin;
  return d.url;
}
