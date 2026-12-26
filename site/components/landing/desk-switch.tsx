'use client';
// Which live desk a widget talks to: Nigeria (naira to a bank) or Kenya (shillings to M-Pesa).
import { DESKS, type DeskInfo } from '../../lib/desks';

export function DeskSwitch({ value, onChange }: { value: DeskInfo['id']; onChange: (id: DeskInfo['id']) => void }) {
  return (
    <div className="deskswitch" role="radiogroup" aria-label="Desk">
      {DESKS.map((d) => (
        <button key={d.id} type="button" role="radio" aria-checked={value === d.id} onClick={() => onChange(d.id)}>
          <img src={d.flag} alt="" width={18} height={12} />
          {d.country} <span>{d.fiat}</span>
        </button>
      ))}
    </div>
  );
}
