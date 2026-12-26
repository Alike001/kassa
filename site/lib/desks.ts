// The live practice desks: one image, one per currency. The main desk also serves this site.
export interface DeskInfo { id: 'ng' | 'ke'; url: string; country: string; fiat: string; flag: string }

export const DESKS: DeskInfo[] = [
  { id: 'ng', url: 'https://kassa.iamalikex.tech', country: 'Nigeria', fiat: 'NGN', flag: '/marks/ng.svg' },
  { id: 'ke', url: 'https://kes.kassa.iamalikex.tech', country: 'Kenya', fiat: 'KES', flag: '/marks/ke.svg' },
];

/** On localhost or the main desk, the Nigeria desk is this page's own server. */
export function deskUrl(d: DeskInfo): string {
  if (d.id === 'ng' && typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === 'kassa.iamalikex.tech')) return location.origin;
  return d.url;
}

// The hero's country choice, shared by the widget and the words around it.
import { useEffect, useState } from 'react';

const EVENT = 'kassa-desk';
let current: DeskInfo['id'] = 'ng';

export function chooseDesk(id: DeskInfo['id']) {
  current = id;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}

/** The chosen desk: Nigeria until the page reads ?desk=ke or someone switches. */
export function useDeskChoice(): DeskInfo['id'] {
  const [id, setId] = useState<DeskInfo['id']>('ng');
  useEffect(() => {
    if (new URLSearchParams(location.search).get('desk') === 'ke') current = 'ke';
    setId(current);
    const on = (e: Event) => setId((e as CustomEvent).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return id;
}
