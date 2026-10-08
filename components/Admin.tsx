'use client';

import { useCallback, useEffect, useState } from 'react';
import { Wordmark } from './Wordmark';
import { trackStyle } from '@/lib/tracks';
import type { TeamStatus } from '@/lib/types';

type QTeam = { id: string; name: string; track: string; seat: string; status: TeamStatus; total: number | null };
type APanel = { id: string; name: string; room: string; open: boolean; password: string; done: number; total: number; queue: QTeam[] };
type State = {
  panels: APanel[];
  unassigned: { id: string; name: string; track: string; seat: string; scored: boolean }[];
  teams: { id: string; name: string; track: string }[];
  rooms: string[];
  stats: { scored: number; teams: number; submissions: number; links: number };
};

const STATUS: Record<TeamStatus, [string, string]> = {
  current: ['NOW', 'bg-red text-white'], next: ['NEXT', 'bg-mustard'], waiting: ['', ''],
  absent: ['ABSENT', 'bg-ink/20 line-through'], done: ['✓', 'bg-sage'],
};

async function call(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { status: res.status });
  return data;
}

export function Admin() {
  const [state, setState] = useState<State | null>(null);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await call('/api/admin/state'));
      setAuthed(true);
    } catch (e) {
      if ((e as { status?: number }).status === 401) setAuthed(false);
      else setMsg({ text: (e as Error).message, bad: true });
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 5000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  /** Run an admin change, then reload. */
  async function act(url: string, body: unknown, ok?: string) {
    setBusy(true);
    try {
      const r = await call(url, body);
      if (ok) setMsg({ text: typeof ok === 'string' ? ok : 'Saved' });
      await load();
      return r;
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }

  const setQueue = (panelId: string, teams: string[], ok = 'Queue updated') => act('/api/admin/queue', { panelId, teams }, ok);

  if (authed === false) {
    return (
      <main className="poster-bg flex min-h-screen items-center justify-center p-6">
        <form className="nb-card w-full max-w-sm space-y-5 p-8"
          onSubmit={async (e) => {
            e.preventDefault();
            try { await call('/api/admin/login', { password }); await load(); } catch (err) { setMsg({ text: (err as Error).message, bad: true }); }
          }}>
          <Wordmark size="sm" />
          <h1 className="font-display text-4xl uppercase leading-none">Admin</h1>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Admin password" required
            className="w-full border-[3px] border-ink bg-white px-3 py-2.5 text-lg outline-none" />
          {msg && <p className="border-[3px] border-ink bg-red px-3 py-2 font-bold text-white">{msg.text}</p>}
          <button className="nb-btn w-full bg-ink py-3 text-xl text-paper">Enter</button>
        </form>
      </main>
    );
  }
  if (!state) return <div className="grid min-h-screen place-items-center font-display text-3xl uppercase">Loading…</div>;

  const rooms = [...new Set([...state.rooms, ...state.panels.map((p) => p.room)])].sort();

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b-[3px] border-ink bg-paper px-5 py-3">
        <Wordmark size="sm" />
        <span className="nb-label">Round 2 · Admin</span>
        <span className="nb-chip bg-sage text-sm">{state.stats.scored}/{state.stats.teams} teams scored</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <a href="/api/admin/export?what=scores" className="nb-btn bg-green py-1 text-sm text-white">⬇ Scores CSV</a>
          <a href="/api/admin/export?what=history" className="nb-btn bg-paper py-1 text-sm">⬇ All submissions</a>
          <button onClick={async () => { await call('/api/admin/logout', {}); setAuthed(false); }} className="nb-btn bg-paper py-1 text-sm">Log out</button>
        </div>
      </header>

      <div className="space-y-8 p-5">
        <AddPanel rooms={rooms} busy={busy} onAdd={(name, room) => act('/api/admin/panels', { op: 'create', name, room }, 'Panel added')} />

        {rooms.map((room) => {
          const panels = state.panels.filter((p) => p.room === room);
          if (!panels.length) return null;
          return (
            <section key={room} className="space-y-3">
              <h2 className="font-display text-3xl uppercase">{room} <span className="text-lg text-ink/50">· board: /board/{room.match(/(\d+)\s*$/)?.[1]}</span></h2>
              <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
                {panels.map((p) => (
                  <PanelCard key={p.id} p={p} panels={state.panels} teams={state.teams} rooms={rooms} busy={busy}
                    update={(patch, ok) => act('/api/admin/panels', { op: 'update', id: p.id, ...patch }, ok)}
                    remove={() => confirm(`Delete ${p.name}? Its ${p.queue.length} teams go to "Not in any queue". Scores are kept.`) && act('/api/admin/panels', { op: 'delete', id: p.id }, 'Panel deleted')}
                    setQueue={setQueue} />
                ))}
              </div>
            </section>
          );
        })}

        <Unassigned state={state} busy={busy} setQueue={setQueue} />
        <LinksImport stats={state.stats} busy={busy} onImport={(csv, replace) => act('/api/admin/links', { csv, replace })} setMsg={setMsg} />
      </div>

      {msg && (
        <div role="status" className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border-[3px] border-ink px-5 py-3 font-bold shadow-[5px_5px_0_0_var(--color-ink)] ${msg.bad ? 'bg-red text-white' : 'bg-mustard'}`}>
          {msg.text}
        </div>
      )}
    </div>
  );
}

function AddPanel({ rooms, busy, onAdd }: { rooms: string[]; busy: boolean; onAdd: (name: string, room: string) => void }) {
  const [name, setName] = useState('');
  const [room, setRoom] = useState(rooms[0] ?? '');
  return (
    <form className="nb-card flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); onAdd(name, room); setName(''); }}>
      <h2 className="nb-label w-full">Add a panel</h2>
      <label className="space-y-1">
        <span className="block text-xs font-bold uppercase">Name (optional)</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Panel 8" className="border-2 border-ink bg-white px-2 py-1.5" />
      </label>
      <label className="space-y-1">
        <span className="block text-xs font-bold uppercase">Room</span>
        <input list="rooms" value={room} onChange={(e) => setRoom(e.target.value)} className="border-2 border-ink bg-white px-2 py-1.5" />
        <datalist id="rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
      </label>
      <button disabled={busy || !room.trim()} className="nb-btn bg-blue text-white">+ Add panel</button>
      <p className="w-full text-xs text-ink/60">A password is generated automatically. Add teams to it from its card or from &quot;Not in any queue&quot;.</p>
    </form>
  );
}

function PanelCard(props: {
  p: APanel; panels: APanel[]; teams: State['teams']; rooms: string[]; busy: boolean;
  update: (patch: Record<string, unknown>, ok?: string) => void; remove: () => void;
  setQueue: (panelId: string, teams: string[], ok?: string) => void;
}) {
  const { p, panels, teams, rooms, busy, update, remove, setQueue } = props;
  const ids = p.queue.map((t) => t.id);
  const owner = new Map(panels.flatMap((x) => x.queue.map((t) => [t.id, x] as const)));
  const move = (from: number, to: number) => {
    const next = [...ids];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setQueue(p.id, next);
  };
  return (
    <div className={`nb-card ${p.open ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-center gap-2 border-b-[3px] border-ink bg-ink px-3 py-2 text-paper">
        <span className="nb-chip border-paper text-paper">{p.id}</span>
        <input defaultValue={p.name} key={p.name} onBlur={(e) => e.target.value.trim() !== p.name && update({ name: e.target.value }, 'Renamed')}
          className="min-w-0 flex-1 border-2 border-paper/40 bg-transparent px-2 py-0.5 font-display text-xl uppercase outline-none focus:border-paper" />
        <span className="font-display">{p.done}/{p.total}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink/20 px-3 py-2 text-sm">
        <button disabled={busy} onClick={() => update({ open: !p.open }, p.open ? 'Panel closed' : 'Panel opened')}
          className={`nb-btn py-0.5 text-xs ${p.open ? 'bg-green text-white' : 'bg-red text-white'}`}>{p.open ? '● Open' : '○ Closed'}</button>
        <select value={p.room} disabled={busy} onChange={(e) => update({ room: e.target.value }, `Moved to ${e.target.value}`)} className="border-2 border-ink bg-white px-1 py-0.5">
          {rooms.map((r) => <option key={r}>{r}</option>)}
        </select>
        <span className="ml-auto font-mono">🔑 {p.password}</span>
        <button disabled={busy} onClick={() => confirm('Generate a new password? The panel will need it to log in again.') && update({ password: '' }, 'New password set')}
          className="text-xs font-bold underline">new</button>
        <button disabled={busy} onClick={remove} className="text-xs font-bold text-red underline">delete</button>
      </div>
      <ol className="max-h-[420px] divide-y divide-ink/10 overflow-y-auto">
        {p.queue.map((t, i) => (
          <li key={t.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="w-5 text-right text-xs text-ink/50">{i + 1}</span>
            <span className="h-3 w-3 shrink-0 border border-ink" style={{ background: trackStyle(t.track).bg }} title={t.track} />
            <b className="font-display">{t.id.slice(-3)}</b>
            <span className="min-w-0 flex-1 truncate" title={`seated ${t.seat}`}>{t.name}</span>
            {STATUS[t.status][0] && <span className={`nb-chip text-[10px] ${STATUS[t.status][1]}`}>{t.status === 'done' ? `✓ ${t.total}` : STATUS[t.status][0]}</span>}
            <button disabled={busy || i === 0} onClick={() => move(i, i - 1)} className="px-1 font-bold disabled:opacity-20" aria-label="Move up">↑</button>
            <button disabled={busy || i === ids.length - 1} onClick={() => move(i, i + 1)} className="px-1 font-bold disabled:opacity-20" aria-label="Move down">↓</button>
            <select value="" disabled={busy} aria-label={`Move ${t.id} to another panel`}
              onChange={(e) => {
                const target = panels.find((x) => x.id === e.target.value);
                if (target) setQueue(target.id, [...target.queue.map((x) => x.id), t.id], `${t.id} moved to ${target.name}`);
              }} className="w-16 border border-ink bg-white text-xs">
              <option value="">Move…</option>
              {panels.filter((x) => x.id !== p.id).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.room}</option>)}
            </select>
            <button disabled={busy} onClick={() => setQueue(p.id, ids.filter((x) => x !== t.id), `${t.id} removed`)} className="px-1 font-bold text-red" aria-label="Remove from queue">✕</button>
          </li>
        ))}
        {!p.queue.length && <li className="px-3 py-3 text-sm text-ink/50">No teams yet.</li>}
      </ol>
      <div className="border-t-2 border-ink/20 px-3 py-2">
        <select value="" disabled={busy} onChange={(e) => e.target.value && setQueue(p.id, [...ids, e.target.value], `${e.target.value} added`)}
          className="w-full border-2 border-ink bg-white px-2 py-1 text-sm">
          <option value="">+ Add a team to the end of this queue…</option>
          {teams.filter((t) => !ids.includes(t.id)).map((t) => (
            <option key={t.id} value={t.id}>{t.id} · {t.name}{owner.get(t.id) ? `  (now in ${owner.get(t.id)!.name})` : '  (not queued)'}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Unassigned({ state, busy, setQueue }: { state: State; busy: boolean; setQueue: (panelId: string, teams: string[], ok?: string) => void }) {
  return (
    <section className="nb-card">
      <h2 className="nb-label border-b-[3px] border-ink px-4 py-2">Not in any queue · {state.unassigned.length}</h2>
      <ul className="divide-y divide-ink/10">
        {state.unassigned.map((t) => (
          <li key={t.id} className="flex items-center gap-3 px-4 py-1.5 text-sm">
            <span className="h-3 w-3 border border-ink" style={{ background: trackStyle(t.track).bg }} />
            <b className="font-display">{t.id}</b><span className="flex-1">{t.name}</span><span className="text-ink/50">{t.seat}{t.scored ? ' · scored' : ''}</span>
            <select value="" disabled={busy} onChange={(e) => {
              const target = state.panels.find((x) => x.id === e.target.value);
              if (target) setQueue(target.id, [...target.queue.map((x) => x.id), t.id], `${t.id} added to ${target.name}`);
            }} className="border-2 border-ink bg-white px-1 py-0.5 text-xs">
              <option value="">Add to panel…</option>
              {state.panels.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.room}</option>)}
            </select>
          </li>
        ))}
        {!state.unassigned.length && <li className="px-4 py-3 text-sm text-ink/50">Every team is in a queue.</li>}
      </ul>
    </section>
  );
}

function LinksImport({ stats, busy, onImport, setMsg }: {
  stats: State['stats']; busy: boolean; onImport: (csv: string, replace: boolean) => Promise<{ imported?: number; teams?: number; unknown?: string[] } | undefined>;
  setMsg: (m: { text: string; bad?: boolean }) => void;
}) {
  const [csv, setCsv] = useState('');
  const [replace, setReplace] = useState(false);
  return (
    <section className="nb-card space-y-3 p-4">
      <h2 className="nb-label">Team links · {stats.links} saved</h2>
      <p className="text-sm">Paste or upload a CSV. First column <b>Team ID</b>, then one column per link, e.g. <code>Team ID,GitHub,Final PPT</code>. Column names become the link names on the dashboard.</p>
      <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} className="text-sm" />
      <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder={'Team ID,GitHub,Final PPT\nDQ3-001,https://github.com/…,https://drive.google.com/…'}
        className="w-full border-2 border-ink bg-white p-2 font-mono text-xs" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace all existing links</label>
      <button disabled={busy || !csv.trim()} className="nb-btn bg-blue text-white"
        onClick={async () => {
          const r = await onImport(csv, replace);
          if (r) setMsg({ text: `Imported ${r.imported} links for ${r.teams} teams${r.unknown?.length ? ` · unknown: ${r.unknown.join(', ')}` : ''}` });
        }}>Import links</button>
    </section>
  );
}
