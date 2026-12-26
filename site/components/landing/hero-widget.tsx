'use client';
// The hero's live demo: the real <CashOut /> widget with a practice wallet, against a live desk.
import { useEffect, useState } from 'react';
import { CashOut } from '../../../src/widget';
import { DESKS, deskUrl, type DeskInfo } from '../../lib/desks';
import { DeskSwitch } from './desk-switch';

export function HeroWidget() {
  const [id, setId] = useState<DeskInfo['id']>('ng');
  const [desk, setDesk] = useState(DESKS[0]!.url);
  const [dark, setDark] = useState(false);
  // ?desk=ke opens the Kenya desk (the search and the Try it menu link here).
  useEffect(() => { if (new URLSearchParams(location.search).get('desk') === 'ke') setId('ke'); }, []);
  useEffect(() => { setDesk(deskUrl(DESKS.find((d) => d.id === id)!)); }, [id]);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => watch.disconnect();
  }, []);
  return (
    <div className="herowidget">
      <DeskSwitch value={id} onChange={setId} />
      <CashOut key={desk} desk={desk} practice theme={dark ? 'dark' : 'light'} defaultAmount="10" />
    </div>
  );
}
