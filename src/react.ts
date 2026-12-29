// kassa-kit/react: React hooks for cash-in and cash-out at any Kassa desk (or any
// SEP-24 anchor Kassa's client speaks to). Wallet tools such as Stellar Wallets Kit
// connect a wallet; these hooks turn its tokens into money in a bank and back.
//
//   const { kassa } = useKassa('https://kassa.iamalikex.tech');
//   const { rate } = useRate(kassa);
//   const { quote } = useQuote(kassa, amount);
//   const { cashOut, transfer, step } = useCashOut(kassa, wallet);
import { createElement, useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Kassa, type Status, type Transfer, type Wallet } from './client.ts';

export { fromKeypair, fromWalletsKit, Kassa, KassaError, type Transfer, type Wallet } from './client.ts';

type Async<T> = { data?: T; error?: Error; loading: boolean };

/** Connects to a desk once: reads its stellar.toml and endpoints. */
export function useKassa(deskUrl: string): { kassa?: Kassa; error?: Error; loading: boolean } {
  const [state, setState] = useState<Async<Kassa>>({ loading: true });
  useEffect(() => {
    let live = true;
    setState({ loading: true });
    Kassa.connect(deskUrl).then((data) => live && setState({ data, loading: false }), (error: Error) => live && setState({ error, loading: false }));
    return () => { live = false; };
  }, [deskUrl]);
  return { kassa: state.data, error: state.error, loading: state.loading };
}

/** The desk's rate (fiat per token), refreshed every `refreshMs`. */
export function useRate(kassa: Kassa | undefined, { refreshMs = 30_000 } = {}): { rate?: string; error?: Error; loading: boolean } {
  const [state, setState] = useState<Async<string>>({ loading: true });
  useEffect(() => {
    if (!kassa) return;
    let live = true;
    const load = () => kassa.rate().then((r) => live && setState({ data: r.rate, loading: false }), (error: Error) => live && setState({ error, loading: false }));
    load();
    const t = setInterval(load, refreshMs);
    return () => { live = false; clearInterval(t); };
  }, [kassa, refreshMs]);
  return { rate: state.data, error: state.error, loading: state.loading };
}

/** What a cash-out of `amount` tokens pays into a bank, after the fee. Waits `debounceMs` after typing stops. */
export function useQuote(kassa: Kassa | undefined, amount: string, { debounceMs = 400, direction = 'out' as 'out' | 'in' } = {}) {
  // Each answer remembers what it was asked, so a cash-out's price is never read as a cash-in's while the next one loads.
  const [state, setState] = useState<{ data?: Awaited<ReturnType<Kassa['quote']>>; error?: Error; kassa?: Kassa; amount?: string; direction?: 'out' | 'in' }>({});
  const wanted = !!kassa && Number(amount) > 0;
  useEffect(() => {
    if (!kassa || !(Number(amount) > 0)) { setState({}); return; }
    let live = true;
    const asked = { kassa, amount, direction };
    const t = setTimeout(() => kassa.quote(amount, direction).then((data) => live && setState({ data, ...asked }), (error: Error) => live && setState({ error, ...asked })), debounceMs);
    return () => { live = false; clearTimeout(t); };
  }, [kassa, amount, debounceMs, direction]);
  const same = wanted && state.kassa === kassa && state.direction === direction;
  const current = same && state.amount === amount;
  // While someone types, the last price for the same direction stays up, marked as loading.
  return { quote: same ? state.data : undefined, error: current ? state.error : undefined, loading: wanted && !current };
}

/** Follows one transfer until it ends, as the desk sees it. */
export function useTransfer(kassa: Kassa | undefined, id: string | undefined, { pollMs = 2_000 } = {}) {
  const [transfer, setTransfer] = useState<Transfer>();
  const [error, setError] = useState<Error>();
  useEffect(() => {
    if (!kassa || !id) return;
    let live = true;
    const tick = async () => {
      try {
        const t = await kassa.transfer(id);
        if (!live) return;
        setTransfer(t);
        if (!FINAL.includes(t.status)) setTimeout(tick, pollMs);
      } catch (e) { if (live) setError(e as Error); }
    };
    tick();
    return () => { live = false; };
  }, [kassa, id, pollMs]);
  return { transfer, error };
}

const FINAL: Status[] = ['completed', 'refunded', 'expired', 'error'];
export type CashOutStep = 'idle' | 'signing-in' | 'opening' | 'paying' | 'bank-paying' | 'paid' | 'failed';

/**
 * Cash-out from a connected wallet: signs in (SEP-10 or SEP-45), opens the cash-out, pays it
 * (through Kassa's fee relay by default, so the wallet needs no XLM), then waits for the bank.
 */
export function useCashOut(kassa: Kassa | undefined, wallet: Wallet | undefined) {
  const [step, setStep] = useState<CashOutStep>('idle');
  const [transfer, setTransfer] = useState<Transfer>();
  const [hash, setHash] = useState<string>();
  const [error, setError] = useState<Error>();
  const signedIn = useRef<string | undefined>(undefined);

  const cashOut = useCallback(async ({ amount, bankAccount, bank, relay = true, customer }: { amount: string; bankAccount: string; bank?: string; relay?: boolean; customer?: { first_name: string; last_name: string; email_address: string } }) => {
    if (!kassa || !wallet) throw new Error('connect to a desk and a wallet first');
    setError(undefined); setHash(undefined); setTransfer(undefined);
    try {
      if (signedIn.current !== wallet.address) {
        setStep('signing-in');
        await kassa.login(wallet);
        if (customer) await kassa.customer(customer);
        signedIn.current = wallet.address;
      }
      setStep('opening');
      const t = await kassa.cashOut({ amount, bankAccount, bank });
      setTransfer(t);
      setStep('paying');
      const paid = await kassa.pay(t, { relay });
      setHash(paid.hash);
      setStep('bank-paying');
      const done = await kassa.wait(t.id, 'completed', { seconds: 240, onChange: setTransfer });
      setTransfer(done);
      setStep('paid');
      return done;
    } catch (e) {
      setError(e as Error);
      setStep('failed');
      throw e;
    }
  }, [kassa, wallet]);

  return { cashOut, step, transfer, hash, error, busy: !['idle', 'paid', 'failed'].includes(step) };
}

const LABEL: Record<CashOutStep, string> = {
  idle: 'Cash out', 'signing-in': 'Sign in with your wallet…', opening: 'Opening the cash-out…', paying: 'Approve in your wallet…',
  'bank-paying': 'The bank is paying…', paid: 'Paid', failed: 'Try again',
};

/** A ready-made button: one press cashes `amount` tokens out to `bankAccount`. Unstyled; pass className. */
export function CashOutButton({ desk, wallet, amount, bankAccount, relay, className, onPaid, onError }: {
  desk: string; wallet?: Wallet; amount: string; bankAccount: string; relay?: boolean; className?: string;
  onPaid?: (t: Transfer) => void; onError?: (e: Error) => void;
}): ReactElement {
  const { kassa } = useKassa(desk);
  const { cashOut, step, busy } = useCashOut(kassa, wallet);
  return createElement('button', {
    type: 'button', className, disabled: !kassa || !wallet || busy, 'data-step': step,
    onClick: () => cashOut({ amount, bankAccount, relay }).then(onPaid, (e: Error) => onError?.(e)),
  }, LABEL[step]);
}
