'use client';
import { useEffect, useState } from 'react';

/** What the robbery page has seen so far, read from the desk. Shows nothing on a desk without the practice. */
export function RobCount() {
  const [seen, setSeen] = useState<{ attempts: number; beyond: string }>();
  useEffect(() => {
    fetch('/demo/state').then((r) => (r.ok ? r.json() : undefined)).then((s) => {
      if (s) setSeen({ attempts: s.attempts, beyond: s.bait.lostBeyondCap });
    }).catch(() => {});
  }, []);
  if (!seen) return null;
  return <p className="robcount"><b>{seen.attempts}</b> tries so far, our own tests included. <b>{seen.beyond}</b> taken beyond the limit in the last day.</p>;
}
