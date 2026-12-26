'use client';
// Words in the hero that follow the country switch, so the page and the widget never disagree.
import { useDeskChoice } from '../../lib/desks';

const WORDS = {
  ng: { money: 'Naira', place: 'a Nigerian bank' },
  ke: { money: 'Shillings', place: 'M-Pesa in Kenya' },
} as const;

export function DeskWord({ kind }: { kind: keyof (typeof WORDS)['ng'] }) {
  const id = useDeskChoice();
  return <span key={id} className="deskword">{WORDS[id][kind]}</span>;
}
