// What each bank currency looks like to a customer: its flag, its symbol, and what a payout goes to.
// Shared by the customer's form (pages.ts) and the <CashOut /> widget (widget.ts).

export interface Fiat {
  code: string;
  symbol: string;
  locale: string;
  /** The field a cash-out pays: a bank account, or a mobile-money number. */
  payee: { label: string; placeholder: string; example: string; short: string; to: string; from: string; gets: string };
  flag: string;
}

const flag = (label: string, body: string) => `<svg viewBox="0 0 3 2" width="26" height="18" role="img" aria-label="${label}" preserveAspectRatio="none" style="border-radius:3px;flex:none">${body}</svg>`;

export const FIATS: Record<string, Fiat> = {
  NGN: {
    code: 'NGN', symbol: '₦', locale: 'en-NG',
    payee: { label: 'Bank account number', placeholder: '10 digits', example: '0123456789', short: 'bank account', to: 'the bank account', from: 'the bank', gets: 'The bank gets' },
    flag: flag('Nigerian naira', '<rect width="3" height="2" fill="#008751"/><rect x="1" width="1" height="2" fill="#fff"/>'),
  },
  KES: {
    code: 'KES', symbol: 'KSh ', locale: 'en-KE',
    payee: { label: 'M-Pesa phone number', placeholder: '07XX XXX XXX', example: '0712345678', short: 'M-Pesa', to: 'the M-Pesa number', from: 'M-Pesa', gets: 'M-Pesa gets' },
    flag: flag('Kenyan shilling', '<rect width="3" height="2" fill="#006600"/><rect width="3" height="1.2" fill="#fff"/><rect width="3" height="1.08" y=".46" fill="#BB0000"/><rect width="3" height=".6" fill="#000"/><rect width="3" height=".08" y=".6" fill="#fff"/><rect width="3" height=".08" y="1.32" fill="#fff"/><ellipse cx="1.5" cy="1" rx=".22" ry=".5" fill="#BB0000" stroke="#000" stroke-width=".06"/>'),
  },
};

export const fiatOf = (code?: string): Fiat => FIATS[(code ?? 'NGN').toUpperCase()] ?? { ...FIATS.NGN!, code: code ?? 'NGN', symbol: '', flag: '' };
