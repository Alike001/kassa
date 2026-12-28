// What each bank currency looks like to a customer: its flag, its symbol, and what a payout goes to.
// Shared by the customer's form (pages.ts) and the <CashOut /> widget (widget.ts).

export interface Fiat {
  code: string;
  symbol: string;
  locale: string;
  /** The field a cash-out pays: a bank account, or a mobile-money number. */
  payee: { label: string; placeholder: string; example: string; short: string; to: string; from: string; gets: string };
  flag: string;
  /** The payee number in its one written form, or undefined when it cannot be one. */
  account: (typed: string) => string | undefined;
  /** What a wrong number gets told. */
  accountRule: string;
  /** Banks a customer picks from (code, name), when the payee is a bank account. */
  banks?: readonly (readonly [string, string])[];
}

/** Nigerian banks and their CBN/NIBSS codes. A Nigerian account number (NUBAN) is 10 digits at one bank. */
export const NG_BANKS = [
  ['044', 'Access Bank'], ['023', 'Citibank'], ['050', 'Ecobank'], ['070', 'Fidelity Bank'], ['011', 'First Bank'],
  ['214', 'FCMB'], ['058', 'GTBank'], ['030', 'Heritage Bank'], ['301', 'Jaiz Bank'], ['082', 'Keystone Bank'],
  ['50211', 'Kuda'], ['50515', 'Moniepoint'], ['999992', 'OPay'], ['999991', 'PalmPay'], ['076', 'Polaris Bank'],
  ['101', 'Providus Bank'], ['221', 'Stanbic IBTC'], ['068', 'Standard Chartered'], ['232', 'Sterling Bank'],
  ['032', 'Union Bank'], ['033', 'UBA'], ['215', 'Unity Bank'], ['035', 'Wema Bank'], ['057', 'Zenith Bank'],
] as const;
export const bankName = (code?: string | null) => NG_BANKS.find(([c]) => c === code)?.[1];

const flag = (label: string, body: string) => `<svg viewBox="0 0 3 2" width="26" height="18" role="img" aria-label="${label}" preserveAspectRatio="none" style="border-radius:3px;flex:none">${body}</svg>`;

export const FIATS: Record<string, Fiat> = {
  NGN: {
    code: 'NGN', symbol: '₦', locale: 'en-NG',
    payee: { label: 'Bank account number', placeholder: '10 digits', example: '0123456789', short: 'bank account', to: 'the bank account', from: 'the bank', gets: 'The bank gets' },
    account: (typed) => { const d = typed.replace(/\D/g, ''); return /^\d{10}$/.test(d) ? d : undefined; },
    accountRule: 'A Nigerian account number (NUBAN) has exactly 10 digits.',
    banks: NG_BANKS,
    flag: flag('Nigerian naira', '<rect width="3" height="2" fill="#008751"/><rect x="1" width="1" height="2" fill="#fff"/>'),
  },
  KES: {
    code: 'KES', symbol: 'KSh ', locale: 'en-KE',
    payee: { label: 'M-Pesa phone number', placeholder: '07XX XXX XXX', example: '0712345678', short: 'M-Pesa', to: 'the M-Pesa number', from: 'M-Pesa', gets: 'M-Pesa gets' },
    // Safaricom numbers: 07XX XXX XXX or 01XX XXX XXX, also written +254 7XX XXX XXX.
    account: (typed) => { const d = typed.replace(/\D/g, '').replace(/^254(?=[17]\d{8}$)/, '0').replace(/^(?=[17]\d{8}$)/, '0'); return /^0[17]\d{8}$/.test(d) ? d : undefined; },
    accountRule: 'An M-Pesa number looks like 07XX XXX XXX or 01XX XXX XXX.',
    flag: flag('Kenyan shilling', '<rect width="3" height="2" fill="#006600"/><rect width="3" height="1.2" fill="#fff"/><rect width="3" height="1.08" y=".46" fill="#BB0000"/><rect width="3" height=".6" fill="#000"/><rect width="3" height=".08" y=".6" fill="#fff"/><rect width="3" height=".08" y="1.32" fill="#fff"/><ellipse cx="1.5" cy="1" rx=".22" ry=".5" fill="#BB0000" stroke="#000" stroke-width=".06"/>'),
  },
};

export const fiatOf = (code?: string): Fiat => FIATS[(code ?? 'NGN').toUpperCase()] ?? {
  ...FIATS.NGN!, code: code ?? 'NGN', symbol: '', flag: '', banks: undefined,
  account: (typed) => (/^\d{6,20}$/.test(typed.trim()) ? typed.trim() : undefined), accountRule: 'Enter a valid bank account number.',
};
