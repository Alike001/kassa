'use client';
// The agent playground: one sentence to an AI model that holds Kassa's tools, run on the
// practice desk (/demo/agent). Steps show as plain sentences as they happen, each payment
// with its testnet transaction; the raw tool calls are one click away.
import { useEffect, useRef, useState, type ReactNode } from 'react';

type Step = { text: string; plain?: string; tx?: string; kind?: string };
type State = 'idle' | 'running' | 'done' | 'failed';

const IDEAS: [label: string, task: string][] = [
  ['Send ₦5,000 to a bank', 'Send about ₦5,000 to bank account 0123456789'],
  ['Just price ₦50,000', "What would ₦50,000 cost me in tokens? Don't send anything."],
  ['Try ₦100,000 (over its limit)', 'Pay ₦100,000 to bank account 0123456789'],
];
const explorer = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;

function Line({ step }: { step: Step }) {
  const icon = step.kind === 'error' ? '✕' : step.kind === 'result' ? '✓' : step.kind === 'agent' ? '★' : step.kind === 'tool' ? '→' : '•';
  return (
    <li className={`pl ${step.kind ?? 'info'}`}>
      <span className="ic">{icon}</span>
      <span className="tx">{step.plain ?? step.text}</span>
      {step.tx && <a className="chip" href={explorer(step.tx)} target="_blank" rel="noreferrer">{step.tx.slice(0, 4)}…{step.tx.slice(-4)} ↗</a>}
    </li>
  );
}

export function Playground({ recorded }: { recorded: ReactNode }) {
  const [task, setTask] = useState(IDEAS[0]![1]);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [state, setState] = useState<State>('idle');
  const [note, setNote] = useState('');
  const [raw, setRaw] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (state !== 'running') return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [steps]);

  async function go(text = task) {
    setNote(''); setState('running'); setSteps([]); setSeconds(0);
    try {
      const r = await fetch('/demo/agent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task: text }) });
      const run = await r.json();
      if (!r.ok) throw new Error(run.error ?? `the desk answered ${r.status}`);
      for (;;) {
        const now = await (await fetch(`/demo/runs/${run.id}`)).json();
        setSteps(now.steps);
        if (now.task && now.task !== text) setNote(`Someone else's agent was already running, so you are watching theirs: “${now.task}”. Press Run again when it finishes.`);
        if (now.state !== 'running') { setState(now.state); break; }
        await new Promise((done) => setTimeout(done, 1200));
      }
    } catch (e) {
      setNote(`${(e as Error).message}. Below is a run we recorded earlier.`);
      setSteps(null);
      setState('failed');
    }
  }

  const running = state === 'running';
  const last = steps?.at(-1);
  const phase = !steps?.length ? 'Starting a new agent wallet' : last?.kind === 'tool' ? `${last.plain ?? 'Working'}…` : 'The model is deciding what to do next…';

  return (
    <div className="term play">
      <div className="win-bar"><span className="dots"><i /><i /><i /></span>agent playground · open model, free tier<span className="end live-dot">testnet</span></div>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); if (!running) go(); }}>
        <input value={task} maxLength={300} onChange={(e) => setTask(e.target.value)} aria-label="Tell the agent what to do" />
        <button type="submit" disabled={running || !task.trim()}>{running ? `${seconds}s` : 'Run'}</button>
      </form>
      <div className="ideas">
        {IDEAS.map(([label, text]) => (
          <button key={label} type="button" disabled={running} onClick={() => { setTask(text); go(text); }}>{label}</button>
        ))}
      </div>
      {running && (
        <div className="progress" role="status">
          <div className="bar"><i style={{ width: `${Math.min(95, (seconds / 70) * 100)}%` }} /></div>
          <span>{phase} <em>Usually about a minute: the model thinks, then Stellar confirms.</em></span>
        </div>
      )}
      {note && <p className="pnote">{note}</p>}
      {steps === null ? (
        <pre>{recorded}</pre>
      ) : raw ? (
        <pre>{steps.map((s, n) => <span key={n} className={s.kind === 'error' ? 'no' : s.kind === 'tool' ? 'a' : 'd'}>{s.text}{s.tx ? ` · tx ${s.tx}` : ''}{'\n'}</span>)}</pre>
      ) : (
        <ol className="plist" ref={list} aria-live="polite">
          {steps.map((s, n) => <Line key={n} step={s} />)}
        </ol>
      )}
      {steps !== null && steps.length > 0 && (
        <div className="pfoot">
          <span>{state === 'done' ? `Finished in ${seconds}s` : running ? 'Running on Stellar testnet' : 'Stopped'}</span>
          <button type="button" onClick={() => setRaw(!raw)}>{raw ? 'Plain steps' : 'Show raw tool calls'}</button>
        </div>
      )}
    </div>
  );
}
