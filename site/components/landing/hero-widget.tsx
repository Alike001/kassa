'use client';
// The hero's live demo: the real <CashOut /> widget with a practice wallet, against this desk.
import { useEffect, useState } from 'react';
import { CashOut } from '../../../src/widget';

export function HeroWidget() {
  const [desk, setDesk] = useState('https://kassa.iamalikex.tech');
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (location.hostname === 'localhost' || location.hostname.endsWith('kassa.iamalikex.tech')) setDesk(location.origin);
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => watch.disconnect();
  }, []);
  return <CashOut desk={desk} practice theme={dark ? 'dark' : 'light'} defaultAmount="10" />;
}
