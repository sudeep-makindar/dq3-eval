'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Wordmark } from '@/components/Wordmark';

type PanelOpt = { id: string; name: string; venue: string; teams: number };

export default function EvaluatorLogin() {
  const router = useRouter();
  const [panels, setPanels] = useState<PanelOpt[]>([]);
  const [name, setName] = useState('');
  const [panel, setPanel] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/login').then((r) => r.json()).then((d) => setPanels(d.panels ?? [])).catch(() => setError('Could not load panels.'));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await fetch('/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, panel, password }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) router.push('/evaluator/dashboard');
    else setError(body.error || 'Login failed.');
  }

  return (
    <main className="poster-bg min-h-screen flex items-center justify-center p-6">
      <form onSubmit={submit} className="nb-card w-full max-w-md p-8 space-y-6">
        <div className="space-y-3">
          <Wordmark size="sm" />
          <h1 className="font-display text-4xl uppercase leading-none">Evaluator login</h1>
          <p className="text-sm">Round 2 · one login per panel laptop. Changing evaluator? Log out and log in again.</p>
        </div>
        <label className="block space-y-1.5">
          <span className="nb-label">Evaluator name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name"
            className="w-full border-[3px] border-ink bg-field px-3 py-2.5 text-lg outline-none focus:shadow-[4px_4px_0_0_var(--color-blue)]"
            placeholder="Dr. …" />
        </label>
        <label className="block space-y-1.5">
          <span className="nb-label">Panel</span>
          <select value={panel} onChange={(e) => setPanel(e.target.value)} required
            className="w-full border-[3px] border-ink bg-field px-3 py-2.5 text-lg outline-none focus:shadow-[4px_4px_0_0_var(--color-blue)]">
            <option value="" disabled>Choose your panel</option>
            {panels.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · {p.venue} · {p.teams} teams</option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="nb-label">Panel password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
            className="w-full border-[3px] border-ink bg-field px-3 py-2.5 text-lg outline-none focus:shadow-[4px_4px_0_0_var(--color-blue)]" />
        </label>
        {error && <p role="alert" className="border-[3px] border-ink bg-red px-3 py-2 font-bold text-white">{error}</p>}
        <button disabled={busy} className="nb-btn bg-green text-white w-full text-2xl py-3">{busy ? 'Checking…' : 'Enter dashboard'}</button>
      </form>
    </main>
  );
}
