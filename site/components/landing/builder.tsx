'use client';
// The cash-out builder: pick a look, try the real widget against the testnet desk, copy the code.
import { useEffect, useMemo, useState } from 'react';
import { CashOut, fromWalletsKit, type Wallet } from '../../../src/widget';
import { DESKS, deskUrl, type DeskInfo } from '../../lib/desks';
import { DeskSwitch } from './desk-switch';

const ACCENTS = [
  { name: 'Kassa', value: '#FDDA24' },
  { name: 'Stellar', value: '#0E0F0C' },
  { name: 'Green', value: '#1E9E62' },
  { name: 'Blue', value: '#2775CA' },
  { name: 'Violet', value: '#6D4AFF' },
];

type Kit = { StellarWalletsKit: any; Networks: any; defaultModules: () => unknown[] };
let kitPromise: Promise<Kit> | undefined;
const loadKit = (origin: string) => (kitPromise ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${origin}/demo/swk.js`).then((m: Kit) => {
  m.StellarWalletsKit.init({ modules: m.defaultModules(), network: m.Networks.TESTNET });
  return m;
}));

export function Builder() {
  const [deskId, setDeskId] = useState<DeskInfo['id']>('ng');
  const [desk, setDesk] = useState(DESKS[0]!.url);
  const [direction, setDirection] = useState<'out' | 'in'>('out');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accent, setAccent] = useState(ACCENTS[0]!.value);
  const [radius, setRadius] = useState(16);
  const [mode, setMode] = useState<'practice' | 'own'>('practice');
  const [wallet, setWallet] = useState<Wallet>();
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (document.documentElement.classList.contains('dark')) setTheme('dark');
  }, []);

  useEffect(() => { setDesk(deskUrl(DESKS.find((d) => d.id === deskId)!)); }, [deskId]);

  const connect = async () => {
    setNote('Opening the wallet list…');
    try {
      const kit = await loadKit(desk);
      const { address } = await kit.StellarWalletsKit.authModal();
      setWallet(fromWalletsKit(kit.StellarWalletsKit, address));
      setNote('');
    } catch (e) { setNote((e as Error).message || 'No wallet connected'); }
  };

  const code = useMemo(() => {
    const props = [
      `desk="${DESKS.find((d) => d.id === deskId)!.url}"`,
      direction === 'in' ? 'direction="in"' : '',
      mode === 'practice' ? 'practice' : 'wallet={wallet}',
      mode === 'own' ? 'onConnect={openWalletModal}' : '',
      theme === 'dark' ? 'theme="dark"' : '',
      accent !== ACCENTS[0]!.value ? `accent="${accent}"` : '',
      radius !== 16 ? `radius={${radius}}` : '',
      mode === 'own' ? 'relay={false}' : '',
      'onPaid={(t) => console.log(t.amountOut)}',
    ].filter(Boolean);
    return `import { CashOut } from 'kassa-kit/widget';\n\n<CashOut\n  ${props.join('\n  ')}\n/>`;
  }, [mode, theme, accent, radius, deskId, direction]);

  return (
    <div className="bld">
      <div className="bld-controls">
        <fieldset>
          <legend>Wallet</legend>
          <div className="seg">
            <button type="button" aria-pressed={mode === 'practice'} onClick={() => { setMode('practice'); setWallet(undefined); }}>Practice</button>
            <button type="button" aria-pressed={mode === 'own'} onClick={() => { setMode('own'); setWallet(undefined); }}>Your wallet</button>
          </div>
          <p className="bld-hint">{mode === 'practice' ? 'A throwaway testnet wallet in this browser. The practice bank tops it up first.' : 'Freighter, xBull, Lobstr, Albedo… through Stellar Wallets Kit. Switch it to testnet.'}</p>
        </fieldset>
        <fieldset>
          <legend>Desk</legend>
          <DeskSwitch value={deskId} onChange={setDeskId} />
          <p className="bld-hint">{deskId === 'ng' ? 'Naira to a bank account.' : 'Kenyan shillings to an M-Pesa number.'} Both are testnet; the payout is simulated.</p>
        </fieldset>
        <fieldset>
          <legend>Starts on</legend>
          <div className="seg">
            <button type="button" aria-pressed={direction === 'out'} onClick={() => setDirection('out')}>Cash out</button>
            <button type="button" aria-pressed={direction === 'in'} onClick={() => setDirection('in')}>Cash in</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Theme</legend>
          <div className="seg">
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Light</button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Dark</button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Accent</legend>
          <div className="bld-swatches">
            {ACCENTS.map((a) => (
              <button key={a.value} type="button" title={a.name} aria-label={a.name} aria-pressed={accent === a.value} style={{ background: a.value }} onClick={() => setAccent(a.value)} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Corners <span>{radius}px</span></legend>
          <input type="range" min={0} max={28} value={radius} onChange={(e) => setRadius(Number(e.target.value))} aria-label="Corner radius" />
        </fieldset>
      </div>
      <div className="bld-stage">
        <CashOut key={`${mode}-${desk}-${direction}`} desk={desk} direction={direction} practice={mode === 'practice'} wallet={mode === 'own' ? wallet : undefined} onConnect={connect} relay={mode === 'practice'} theme={theme} accent={accent} radius={radius} />
        {note && <p className="bld-note">{note}</p>}
      </div>
      <div className="bld-code">
        <div className="bld-code-head">
          <span>React</span>
          <button type="button" onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1400); }}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
        <pre><code>{code}</code></pre>
        <p className="bld-hint">npm i kassa-kit @stellar/stellar-sdk</p>
      </div>
    </div>
  );
}
