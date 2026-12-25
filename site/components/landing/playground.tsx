'use client';
// The agent playground: one sentence to an AI model that holds Kassa's tools, run on the
// practice desk (/demo/agent). Each step shows as it happens, with its testnet transaction.
import { useState, type ReactNode } from 'react';

type Step = { text: string; tx?: string; kind?: string };
const IDEAS = ['Send about ₦5,000 to bank account 0123456789', 'What would ₦50,000 cost me in tokens? Don\'t send anything.', 'Pay ₦100,000 to 0123456789'];
const tx = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;

export function Playground({ recorded }: { recorded: ReactNode }) {
  const [task, setTask] = useState(IDEAS[0]!);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'failed'>('idle');
  const [error, setError] = useState('');

  async function go() {
    setError('');
    setState('running');
    setSteps([]);
    try {
      const r = await fetch('/demo/agent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task }) });
      const run = await r.json();
      if (!r.ok) throw new Error(run.error ?? `the desk answered ${r.status}`);
      for (;;) {
        const now = await (await fetch(`/demo/runs/${run.id}`)).json();
        setSteps(now.steps);
        if (now.task && now.task !== task) setError(`Another visitor's agent was already running, so you are watching theirs: "${now.task}"`);
        if (now.state !== 'running') { setState(now.state); break; }
        await new Promise((done) => setTimeout(done, 1500));
      }
    } catch (e) {
      setError((e as Error).message);
      setState('failed');
    }
  }

  return (
    <div className="term">
      <div className="win-bar"><span className="dots"><i /><i /><i /></span>agent playground · gpt-oss-120b · free tier<span className="end" style={{ color: '#6fc79a' }}>● testnet</span></div>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); if (state !== 'running') go(); }}>
        <input value={task} maxLength={300} onChange={(e) => setTask(e.target.value)} aria-label="Tell the agent what to do" />
        <button type="submit" disabled={state === 'running' || !task.trim()}>{state === 'running' ? 'Running…' : 'Run'}</button>
      </form>
      <div className="ideas">{IDEAS.map((i) => <button key={i} type="button" onClick={() => setTask(i)}>{i}</button>)}</div>
      {steps === null ? (
        <pre>{recorded}</pre>
      ) : (
        <pre aria-live="polite">
          {steps.map((s, n) => (
            <span key={n} className={s.kind === 'tool' ? 'a' : s.kind === 'error' ? 'no' : s.kind === 'agent' ? 'p' : s.kind === 'result' ? 'd' : 'd'}>
              {s.kind === 'tool' ? '→ ' : s.kind === 'agent' ? 'agent  ' : '  '}{s.text}
              {s.tx && <> <a className="ok" href={tx(s.tx)} target="_blank" rel="noreferrer">tx {s.tx.slice(0, 8)}… ↗</a></>}
              {'\n'}
            </span>
          ))}
          {state === 'running' && <span className="d">  … waiting for the model and Stellar testnet{'\n'}</span>}
          {error && <span className="no">{error}{'\n'}</span>}
        </pre>
      )}
    </div>
  );
}
