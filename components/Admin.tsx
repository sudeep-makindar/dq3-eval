'use client';

import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { Wordmark } from './Wordmark';
import { ThemeToggle } from './ThemeToggle';
import { trackStyle } from '@/lib/tracks';
import { weightedTotal } from '@/lib/score';
import type { Criterion, Score, TeamStatus } from '@/lib/types';

type QTeam = { id: string; name: string; track: string; seat: string; status: TeamStatus; total: number | null };
type APanel = { id: string; name: string; room: string; open: boolean; password: string; paused: boolean; hidden: boolean; note: string; done: number; total: number; queue: QTeam[] };
type Group = { key: string; done: number; total: number };
type SheetRow = { id: string; name: string; track: string; panel: string; room: string; r1: number | null; score: Score | null; submissions: number };
type State = {
  panels: APanel[];
  unassigned: { id: string; name: string; track: string; seat: string; scored: boolean }[];
  teams: { id: string; name: string; track: string }[];
  rooms: string[];
  stats: { scored: number; teams: number; submissions: number; links: number };
  live: {
    scored: number; teams: number; absentNow: number; openPanels: number; panelsTotal: number; avgTotal: number | null; lastScoredAt: string | null;
    perPanel: { id: string; name: string; room: string; open: boolean; paused: boolean; done: number; total: number; current: string | null }[];
    perTrack: Group[]; perRoom: Group[];
  };
  sheet: SheetRow[];
  history: Score[];
  criteria: Record<string, Criterion[]>;
  roomNotes: Record<string, string>;
};
type Tab = 'live' | 'queues' | 'scores' | 'links';
type Msg = { text: string; bad?: boolean };

const STATUS: Record<TeamStatus, string> = { current: 'NOW', next: 'NEXT', waiting: '', absent: 'ABSENT', noshow: 'NO-SHOW', done: '✓' };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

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
  const [tab, setTab] = useState<Tab>('live');
  const [msg, setMsg] = useState<Msg | null>(null);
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
    const t = setInterval(load, 4000);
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
      if (ok) setMsg({ text: ok });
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
            className="w-full border-[3px] border-ink bg-field px-3 py-2.5 text-lg outline-none" />
          {msg && <p className="border-[3px] border-ink bg-red px-3 py-2 font-bold text-white">{msg.text}</p>}
          <button className="nb-btn w-full bg-red py-3 text-xl text-white">Enter</button>
        </form>
      </main>
    );
  }
  if (!state) return <div className="grid min-h-screen place-items-center font-display text-3xl uppercase">Loading…</div>;

  const rooms = [...new Set([...state.rooms, ...state.panels.map((p) => p.room)])].sort();
  const TABS: [Tab, string][] = [['live', 'Live'], ['queues', 'Queues'], ['scores', `Scores · ${state.live.scored}/${state.live.teams}`], ['links', 'Links']];

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 border-b-[3px] border-ink bg-paper">
        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
          <Wordmark size="sm" />
          <span className="nb-label">Round 2 · Admin</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <button onClick={async () => { await call('/api/admin/logout', {}); setAuthed(false); }} className="nb-btn bg-paper py-1 text-sm">Log out</button>
          </div>
        </div>
        <nav className="flex gap-0 border-t-[3px] border-ink">
          {TABS.map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`nb-label border-r-[3px] border-ink px-5 py-2 ${tab === k ? 'bg-ink text-paper' : 'bg-paper hover:bg-mustard'}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="space-y-8 p-5">
        {tab === 'live' && <Live live={state.live} />}

        {tab === 'queues' && (
          <>
            <AddPanel rooms={rooms} busy={busy} onAdd={(name, room) => act('/api/admin/panels', { op: 'create', name, room }, 'Panel added')} />
            <BulkBar label="All panels" panels={state.panels} busy={busy}
              bulk={(patch, ok) => act('/api/admin/panels', { op: 'bulk', ...patch }, ok)} />
            {rooms.map((room) => {
              const panels = state.panels.filter((p) => p.room === room);
              if (!panels.length) return null;
              return (
                <section key={room} className="space-y-3">
                  <h2 className="font-display text-3xl uppercase">{room} <span className="text-lg opacity-50">· board /board/{room.match(/(\d+)\s*$/)?.[1]}</span></h2>
                  <BulkBar label={room} panels={panels} busy={busy}
                    bulk={(patch, ok) => act('/api/admin/panels', { op: 'bulk', room, ...patch }, ok)}
                    note={state.roomNotes[room] ?? ''}
                    setNote={(note) => act('/api/admin/panels', { op: 'roomNote', room, note }, note ? `Board message set for ${room}` : `Board message cleared for ${room}`)} />
                  <div className="grid gap-5 xl:grid-cols-2">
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
            <Unassigned state={state} busy={busy} setQueue={setQueue}
              unassign={(teamId) => act('/api/admin/queue', { op: 'unassign', teamId }, `${teamId} taken out of its queue`)} />
          </>
        )}

        {tab === 'scores' && <Scores state={state} busy={busy} act={act} />}

        {tab === 'links' && <LinksImport stats={state.stats} busy={busy} onImport={(csv, replace) => act('/api/admin/links', { csv, replace })} setMsg={setMsg} />}
      </div>

      {msg && (
        <div role="status" className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border-[3px] border-ink px-5 py-3 font-bold shadow-[5px_5px_0_0_var(--color-shadow)] ${msg.bad ? 'bg-red text-white' : 'bg-mustard'}`}>
          {msg.text}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- live
function Bar({ done, total, color = 'var(--color-green)' }: { done: number; total: number; color?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-4 w-full border-2 border-ink bg-field" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

function Live({ live }: { live: State['live'] }) {
  const pct = live.teams ? Math.round((live.scored / live.teams) * 100) : 0;
  const tiles: [string, string, string][] = [
    ['Teams scored', `${live.scored}/${live.teams}`, 'bg-green text-white'],
    ['Remaining', String(live.teams - live.scored), 'bg-mustard'],
    ['Absent now', String(live.absentNow), 'bg-red text-white'],
    ['Panels open', `${live.openPanels}/${live.panelsTotal}`, 'bg-blue text-white'],
    ['Average R2', live.avgTotal === null ? '–' : `${live.avgTotal}/100`, 'bg-paper'],
    ['Last score', live.lastScoredAt ? time(live.lastScoredAt) : '–', 'bg-paper'],
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map(([label, value, cls]) => (
          <div key={label} className={`nb-card ${cls} p-4`}>
            <div className="nb-label opacity-80">{label}</div>
            <div className="font-display text-5xl leading-tight">{value}</div>
          </div>
        ))}
      </div>
      <div className="nb-card space-y-2 p-4">
        <div className="flex justify-between"><span className="nb-label">Overall progress</span><b>{pct}%</b></div>
        <Bar done={live.scored} total={live.teams} />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="nb-card p-4 xl:col-span-2">
          <h3 className="nb-label mb-3">Panels</h3>
          <ul className="space-y-3">
            {live.perPanel.map((p) => (
              <li key={p.id} className={`grid grid-cols-[150px_1fr_auto] items-center gap-3 ${p.open ? '' : 'opacity-50'}`}>
                <div>
                  <b>{p.name}</b>
                  <div className="text-xs opacity-60">{p.room}{p.open ? '' : ' · closed'}{p.paused ? ' · ⏸ paused' : ''}</div>
                </div>
                <div className="space-y-1">
                  <Bar done={p.done} total={p.total} color="var(--color-blue)" />
                  <div className="text-xs">{p.current ? <>Now: <b>{p.current}</b></> : p.total ? 'All done ✓' : 'No teams'}</div>
                </div>
                <span className="font-display text-xl">{p.done}/{p.total}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-5">
          {([['By problem statement', live.perTrack, true], ['By room', live.perRoom, false]] as const).map(([title, rows, isTrack]) => (
            <div key={title} className="nb-card p-4">
              <h3 className="nb-label mb-3">{title}</h3>
              <ul className="space-y-2">
                {rows.map((g) => (
                  <li key={g.key} className="grid grid-cols-[90px_1fr_auto] items-center gap-2 text-sm">
                    <b>{g.key}</b>
                    <Bar done={g.done} total={g.total} color={isTrack ? trackStyle(g.key).bg : 'var(--color-mustard)'} />
                    <span className="font-display">{g.done}/{g.total}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- queues
function AddPanel({ rooms, busy, onAdd }: { rooms: string[]; busy: boolean; onAdd: (name: string, room: string) => void }) {
  const [name, setName] = useState('');
  const [room, setRoom] = useState(rooms[0] ?? '');
  return (
    <form className="nb-card flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); onAdd(name, room); setName(''); }}>
      <h2 className="nb-label w-full">Add a panel</h2>
      <label className="space-y-1">
        <span className="block text-xs font-bold uppercase">Name (optional)</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Panel 8" className="border-2 border-ink bg-field px-2 py-1.5" />
      </label>
      <label className="space-y-1">
        <span className="block text-xs font-bold uppercase">Room</span>
        <input list="rooms" value={room} onChange={(e) => setRoom(e.target.value)} className="border-2 border-ink bg-field px-2 py-1.5" />
        <datalist id="rooms">{rooms.map((r) => <option key={r} value={r} />)}</datalist>
      </label>
      <button disabled={busy || !room.trim()} className="nb-btn bg-blue text-white">+ Add panel</button>
      <p className="w-full text-xs opacity-60">A password is generated automatically. Drag team tiles to reorder them or move them to any panel; drop one on &quot;Not in any queue&quot; to take it out.</p>
    </form>
  );
}

// Drag and drop: a dragged team carries its ID; panels and "Not in any queue" accept drops.
const DRAG_TYPE = 'application/x-dq3-team';
const dragStart = (id: string) => (e: DragEvent) => { e.dataTransfer.setData(DRAG_TYPE, id); e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; };
const isTeamDrag = (e: DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);

function TeamTile({ t, index, count, panels, panelId, busy, marker, onMove, onSend, onRemove, onDragOver, onDrop }: {
  t: QTeam; index: number; count: number; panels: APanel[]; panelId: string; busy: boolean; marker: 'before' | 'after' | null;
  onMove: (to: number) => void; onSend: (panel: APanel) => void; onRemove: () => void;
  onDragOver: (side: 'before' | 'after') => void; onDrop: (side: 'before' | 'after', teamId: string) => void;
}) {
  const side = (e: DragEvent) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientX < r.left + r.width / 2 ? 'before' : 'after'; };
  const s = trackStyle(t.track);
  const ring = t.status === 'current' ? 'outline outline-[3px] outline-red' : t.status === 'next' ? 'outline outline-[3px] outline-mustard' : '';
  return (
    <li draggable={!busy} onDragStart={dragStart(t.id)}
      onDragOver={(e) => { if (!isTeamDrag(e)) return; e.preventDefault(); e.stopPropagation(); onDragOver(side(e)); }}
      onDrop={(e) => { const id = e.dataTransfer.getData(DRAG_TYPE); if (!id) return; e.preventDefault(); e.stopPropagation(); onDrop(side(e), id); }}
      title="Drag to reorder, or onto another panel"
      className={`relative flex cursor-grab flex-col border-[3px] border-ink bg-field active:cursor-grabbing ${t.status === 'done' || t.status === 'absent' || t.status === 'noshow' ? 'opacity-55' : ''} ${ring}`}>
      {marker && <span className={`pointer-events-none absolute inset-y-0 w-1.5 bg-blue ${marker === 'before' ? '-left-[7px]' : '-right-[7px]'}`} />}
      <div className="flex items-center justify-between px-1.5 pt-1 text-[10px] font-bold opacity-60">
        <span>#{index + 1}</span>
        {STATUS[t.status] && <span>{t.status === 'done' ? `✓ ${t.total}` : STATUS[t.status]}</span>}
      </div>
      <div className="px-1.5 font-display text-2xl leading-none">{t.id.slice(-3)}</div>
      <div className="truncate px-1.5 text-[11px] leading-tight" title={`${t.name} · seated ${t.seat}`}>{t.name}</div>
      <span className="mx-1.5 my-1 self-start border-2 border-ink px-1 text-[10px] font-bold" style={{ background: s.bg, color: s.fg }}>{t.track}</span>
      <div className="mt-auto flex items-center border-t-2 border-ink/20 text-xs">
        <button disabled={busy || index === 0} onClick={() => onMove(index - 1)} className="flex-1 py-0.5 font-bold disabled:opacity-20" aria-label={`Move ${t.id} earlier`}>←</button>
        <button disabled={busy || index === count - 1} onClick={() => onMove(index + 1)} className="flex-1 py-0.5 font-bold disabled:opacity-20" aria-label={`Move ${t.id} later`}>→</button>
        <select value="" disabled={busy} aria-label={`Move ${t.id} to another panel`} title="Move to another panel"
          onChange={(e) => { const p = panels.find((x) => x.id === e.target.value); if (p) onSend(p); }}
          className="w-6 flex-1 cursor-pointer appearance-none bg-transparent text-center font-bold">
          <option value="">⇄</option>
          {panels.filter((x) => x.id !== panelId).map((x) => <option key={x.id} value={x.id}>{x.name} · {x.room}</option>)}
        </select>
        <button disabled={busy} onClick={onRemove} className="flex-1 py-0.5 font-bold text-red" aria-label={`Remove ${t.id} from queue`}>✕</button>
      </div>
    </li>
  );
}

/** Pause/resume and hide/show for a group of panels (all, or one room), plus that room's board message. */
function BulkBar({ label, panels, busy, bulk, note, setNote }: {
  label: string; panels: APanel[]; busy: boolean; bulk: (patch: { paused?: boolean; hidden?: boolean }, ok: string) => void;
  note?: string; setNote?: (note: string) => void;
}) {
  const paused = panels.filter((p) => p.paused).length;
  const hidden = panels.filter((p) => p.hidden).length;
  const btn = 'nb-btn py-0.5 text-xs disabled:opacity-30';
  return (
    <div className="flex flex-wrap items-center gap-2 border-[3px] border-ink bg-paper px-3 py-2 text-sm">
      <b className="font-display uppercase">{label}</b>
      <span className="text-xs opacity-70">{paused}/{panels.length} paused · {hidden} hidden</span>
      <button disabled={busy || paused === panels.length} onClick={() => bulk({ paused: true }, `${label}: paused`)} className={`${btn} bg-mustard`}>⏸ Pause all</button>
      <button disabled={busy || paused === 0} onClick={() => bulk({ paused: false }, `${label}: resumed`)} className={`${btn} bg-green text-white`}>▶ Resume all</button>
      <button disabled={busy || hidden === panels.length} onClick={() => confirm(`Hide ${panels.length} panel(s) from the board${setNote ? ' in this room' : 's'}?`) && bulk({ hidden: true }, `${label}: hidden`)} className={`${btn} bg-paper`}>🙈 Hide all</button>
      <button disabled={busy || hidden === 0} onClick={() => bulk({ hidden: false }, `${label}: shown`)} className={`${btn} bg-paper`}>👁 Show all</button>
      {setNote && (
        <input defaultValue={note} key={`rn-${note}`} maxLength={200} placeholder="📣 Message across this room's board (Enter to save, empty to clear)"
          onBlur={(e) => e.target.value.trim() !== (note ?? '') && setNote(e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-w-[220px] flex-1 border-2 border-ink bg-field px-2 py-0.5 text-sm outline-none" aria-label={`Board message for ${label}`} />
      )}
    </div>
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
  const [over, setOver] = useState<{ id: string | null; side: 'before' | 'after' } | null>(null);
  const move = (from: number, to: number) => {
    const next = [...ids];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setQueue(p.id, next);
  };
  /** Drop a team before/after another tile (or at the end when anchor is null). Works across panels and rooms. */
  const dropTeam = (teamId: string, anchor: string | null, side: 'before' | 'after') => {
    setOver(null);
    const next = ids.filter((x) => x !== teamId);
    let pos = anchor === null ? next.length : next.indexOf(anchor);
    if (pos < 0) pos = ids.indexOf(teamId); // dropped on itself: stays put
    else if (anchor !== null && side === 'after') pos++;
    next.splice(pos, 0, teamId);
    if (next.join() === ids.join()) return;
    setQueue(p.id, next, ids.includes(teamId) ? 'Queue updated' : `${teamId} moved to ${p.name}`);
  };
  return (
    <div className={`nb-card ${p.open && !p.hidden ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-center gap-2 border-b-[3px] border-ink bg-ink px-3 py-2 text-paper">
        <span className="nb-chip border-paper">{p.id}</span>
        <input defaultValue={p.name} key={p.name} onBlur={(e) => e.target.value.trim() !== p.name && update({ name: e.target.value }, 'Renamed')}
          className="min-w-0 flex-1 border-2 border-paper/40 bg-transparent px-2 py-0.5 font-display text-xl uppercase outline-none focus:border-paper" aria-label="Panel name" />
        {p.paused && <span className="nb-chip border-paper bg-mustard text-[#141414]">⏸ Paused</span>}
        {p.hidden && <span className="nb-chip border-paper">Hidden</span>}
        <span className="font-display">{p.done}/{p.total} done</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink/20 px-3 py-2 text-sm">
        <button disabled={busy} onClick={() => update({ open: !p.open }, p.open ? 'Panel closed' : 'Panel opened')}
          className={`nb-btn py-0.5 text-xs text-white ${p.open ? 'bg-green' : 'bg-red'}`}>{p.open ? '● Open' : '○ Closed'}</button>
        <button disabled={busy} onClick={() => update({ paused: !p.paused }, p.paused ? `${p.name} resumed` : `${p.name} paused`)}
          className={`nb-btn py-0.5 text-xs ${p.paused ? 'bg-mustard' : 'bg-paper'}`} title="Break: the board shows Paused; the queue is kept">{p.paused ? '▶ Resume' : '⏸ Pause'}</button>
        <button disabled={busy} onClick={() => update({ hidden: !p.hidden }, p.hidden ? `${p.name} shown on the board` : `${p.name} hidden from the board`)}
          className={`nb-btn py-0.5 text-xs ${p.hidden ? 'bg-ink text-paper' : 'bg-paper'}`} title="Hide from the board and Live stats (evaluators can still log in)">{p.hidden ? '👁 Show' : '🙈 Hide'}</button>
        <select value={p.room} disabled={busy} onChange={(e) => update({ room: e.target.value }, `Moved to ${e.target.value}`)} className="border-2 border-ink bg-field px-1 py-0.5" aria-label="Room">
          {rooms.map((r) => <option key={r}>{r}</option>)}
        </select>
        <span className="ml-auto font-mono">🔑 {p.password}</span>
        <button disabled={busy} onClick={() => confirm('Generate a new password? The panel will need it to log in again.') && update({ password: '' }, 'New password set')} className="text-xs font-bold underline">new</button>
        <button disabled={busy} onClick={remove} className="text-xs font-bold text-red underline">delete</button>
      </div>
      <div className="flex items-center gap-2 border-b-2 border-ink/20 px-3 py-1.5">
        <span className="text-xs font-bold">📣</span>
        <input defaultValue={p.note} key={`note-${p.note}`} maxLength={140} placeholder="Message on this panel's board tile (Enter to save, empty to clear)"
          onBlur={(e) => e.target.value.trim() !== p.note && update({ note: e.target.value }, e.target.value.trim() ? 'Panel message set' : 'Panel message cleared')}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-w-0 flex-1 border-2 border-ink/30 bg-field px-2 py-0.5 text-sm outline-none focus:border-ink" aria-label="Panel board message" />
      </div>
      <ol className={`grid min-h-16 grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 p-3 ${over?.id === null ? 'bg-blue/15' : ''}`}
        onDragOver={(e) => { if (!isTeamDrag(e) || busy) return; e.preventDefault(); setOver({ id: null, side: 'after' }); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
        onDrop={(e) => { const id = e.dataTransfer.getData(DRAG_TYPE); if (!id) return; e.preventDefault(); dropTeam(id, null, 'after'); }}>
        {p.queue.map((t, i) => (
          <TeamTile key={t.id} t={t} index={i} count={ids.length} panels={panels} panelId={p.id} busy={busy}
            marker={over?.id === t.id ? over.side : null}
            onDragOver={(side) => !busy && (over?.id !== t.id || over.side !== side) && setOver({ id: t.id, side })}
            onDrop={(side, id) => !busy && dropTeam(id, t.id, side)}
            onMove={(to) => move(i, to)}
            onSend={(target) => setQueue(target.id, [...target.queue.map((x) => x.id), t.id], `${t.id} moved to ${target.name}`)}
            onRemove={() => setQueue(p.id, ids.filter((x) => x !== t.id), `${t.id} removed`)} />
        ))}
        {!p.queue.length && <li className="col-span-full py-2 text-sm opacity-50">No teams yet. Drag teams here.</li>}
      </ol>
      <div className="border-t-2 border-ink/20 px-3 py-2">
        <select value="" disabled={busy} onChange={(e) => e.target.value && setQueue(p.id, [...ids, e.target.value], `${e.target.value} added`)}
          className="w-full border-2 border-ink bg-field px-2 py-1 text-sm" aria-label="Add a team">
          <option value="">+ Add a team to the end of this queue…</option>
          {teams.filter((t) => !ids.includes(t.id)).map((t) => (
            <option key={t.id} value={t.id}>{t.id} · {t.name} · {t.track}{owner.get(t.id) ? `  (now in ${owner.get(t.id)!.name})` : '  (not queued)'}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Unassigned({ state, busy, setQueue, unassign }: { state: State; busy: boolean; setQueue: (panelId: string, teams: string[], ok?: string) => void; unassign: (teamId: string) => void }) {
  const [over, setOver] = useState(false);
  const free = new Set(state.unassigned.map((t) => t.id));
  return (
    <section className={`nb-card ${over ? 'bg-blue/15' : ''}`}
      onDragOver={(e) => { if (!isTeamDrag(e) || busy) return; e.preventDefault(); setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { const id = e.dataTransfer.getData(DRAG_TYPE); setOver(false); if (!id || free.has(id)) return; e.preventDefault(); unassign(id); }}>
      <h2 className="nb-label border-b-[3px] border-ink px-4 py-2">Not in any queue · {state.unassigned.length}</h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2 p-3">
        {state.unassigned.map((t) => (
          <li key={t.id} draggable={!busy} onDragStart={dragStart(t.id)} className="cursor-grab border-[3px] border-ink bg-field p-1.5 text-sm active:cursor-grabbing">
            <div className="font-display text-xl leading-none">{t.id.slice(-3)}</div>
            <div className="truncate text-xs">{t.name}</div>
            <span className="my-1 inline-block border-2 border-ink px-1 text-[10px] font-bold" style={{ background: trackStyle(t.track).bg, color: trackStyle(t.track).fg }}>{t.track}</span>
            <select value="" disabled={busy} onChange={(e) => {
              const target = state.panels.find((x) => x.id === e.target.value);
              if (target) setQueue(target.id, [...target.queue.map((x) => x.id), t.id], `${t.id} added to ${target.name}`);
            }} className="w-full border-2 border-ink bg-field text-xs" aria-label={`Add ${t.id} to a panel`}>
              <option value="">Add to panel…</option>
              {state.panels.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.room}</option>)}
            </select>
          </li>
        ))}
        {!state.unassigned.length && <li className="col-span-full text-sm opacity-50">Every team is in a queue.</li>}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- scores
function Scores({ state, busy, act }: { state: State; busy: boolean; act: (url: string, body: unknown, ok?: string) => Promise<unknown> }) {
  const [track, setTrack] = useState('');
  const [filter, setFilter] = useState<'all' | 'scored' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'id' | 'r2' | 'r1'>('id');
  const [editing, setEditing] = useState<SheetRow | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const rows = useMemo(() => {
    const r = state.sheet.filter((x) =>
      (!track || x.track === track) &&
      (filter === 'all' || (filter === 'scored' ? !!x.score : !x.score)) &&
      `${x.id} ${x.name} ${x.panel}`.toLowerCase().includes(search.toLowerCase()));
    const key = (x: SheetRow) => (sort === 'r2' ? x.score?.total ?? -1 : sort === 'r1' ? x.r1 ?? -1 : 0);
    return sort === 'id' ? r : [...r].sort((a, b) => key(b) - key(a));
  }, [state.sheet, track, filter, search, sort]);

  const history = (teamId: string) => state.history.filter((h) => h.teamId === teamId);

  return (
    <div className="space-y-4">
      <div className="nb-card flex flex-wrap items-center gap-3 p-3">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search team / panel" className="border-2 border-ink bg-field px-2 py-1.5 text-sm" />
        <select value={track} onChange={(e) => setTrack(e.target.value)} className="border-2 border-ink bg-field px-2 py-1.5 text-sm" aria-label="Problem statement">
          <option value="">All problem statements</option>
          {['DQCL', 'DQBH', 'DQPS', 'DQNM', 'DQWL'].map((t) => <option key={t}>{t}</option>)}
        </select>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="border-2 border-ink bg-field px-2 py-1.5 text-sm" aria-label="Status">
          <option value="all">All teams</option><option value="scored">Scored</option><option value="pending">Not scored yet</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="border-2 border-ink bg-field px-2 py-1.5 text-sm" aria-label="Sort">
          <option value="id">Sort: Team ID</option><option value="r2">Sort: Round 2 total ↓</option><option value="r1">Sort: Round 1 total ↓</option>
        </select>
        <span className="text-sm opacity-70">{rows.length} shown</span>
        <div className="ml-auto flex gap-2">
          <a href="/api/admin/export?what=scores" className="nb-btn bg-green py-1 text-sm text-white">⬇ Final sheet CSV</a>
          <a href="/api/admin/export?what=history" className="nb-btn bg-paper py-1 text-sm">⬇ All submissions</a>
        </div>
      </div>

      <div className="nb-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-ink text-paper">
            <tr className="text-left">
              {['Team', 'PS', 'Panel', 'R1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'R2 total', 'Scored by', ''].map((h) => (
                <th key={h} className="px-2 py-2 font-display font-normal uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <FragmentRows key={r.id} r={r} open={open === r.id} toggle={() => setOpen(open === r.id ? null : r.id)}
                history={history(r.id)} busy={busy} onEdit={() => setEditing(r)}
                onRevert={() => r.score && confirm(`Delete ${r.id}'s latest submission (${r.score.total}/100 by ${r.score.evaluator})?${r.submissions > 1 ? ' The previous one becomes current.' : ' The team becomes unscored and returns to its queue.'}`) &&
                  act('/api/admin/scores', { op: 'delete', id: r.score.id }, `${r.id}: latest submission removed`)}
                onClear={() => confirm(`Remove ALL ${r.submissions} submission(s) for ${r.id}? The team becomes unscored and returns to its queue.`) &&
                  act('/api/admin/scores', { op: 'clear', teamId: r.id }, `${r.id}: all submissions removed`)}
                onDeleteOne={(h) => confirm(`Delete this submission (${h.total}/100 by ${h.evaluator} at ${time(h.ts)})?`) &&
                  act('/api/admin/scores', { op: 'delete', id: h.id }, 'Submission deleted')} />
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditScore row={editing} criteria={state.criteria[editing.track] ?? []} busy={busy} onClose={() => setEditing(null)}
          onSave={async (c, remarks) => {
            await act('/api/admin/scores', { op: 'set', teamId: editing.id, c, remarks }, `${editing.id} corrected to ${weightedTotal(c, state.criteria[editing.track]?.map((x) => x.weight) ?? [])}/100`);
            setEditing(null);
          }} />
      )}
    </div>
  );
}

function FragmentRows({ r, open, toggle, history, busy, onEdit, onRevert, onClear, onDeleteOne }: {
  r: SheetRow; open: boolean; toggle: () => void; history: Score[]; busy: boolean;
  onEdit: () => void; onRevert: () => void; onClear: () => void; onDeleteOne: (h: Score) => void;
}) {
  const s = r.score;
  return (
    <>
      <tr className={`border-t-2 border-ink/15 ${s ? '' : 'opacity-60'}`}>
        <td className="px-2 py-1.5"><b className="font-display">{r.id}</b> <span className="opacity-80">{r.name}</span></td>
        <td className="px-2"><span className="border-2 border-ink px-1 text-[10px] font-bold" style={{ background: trackStyle(r.track).bg, color: trackStyle(r.track).fg }}>{r.track}</span></td>
        <td className="px-2 text-xs">{r.panel || '–'}</td>
        <td className="px-2">{r.r1 ?? '–'}</td>
        {[0, 1, 2, 3, 4, 5].map((i) => <td key={i} className="px-2">{s ? s.c[i] : ''}</td>)}
        <td className="px-2 font-display text-lg">{s ? s.total : '–'}</td>
        <td className="px-2 text-xs">{s ? `${s.evaluator} · ${time(s.ts)}` : 'not scored'}</td>
        <td className="whitespace-nowrap px-2 text-right">
          <button disabled={busy} onClick={onEdit} className="px-1 text-xs font-bold underline">{s ? 'edit' : 'enter'}</button>
          {s && <button disabled={busy} onClick={onRevert} className="px-1 text-xs font-bold text-red underline">revert</button>}
          {r.submissions > 0 && <button onClick={toggle} className="px-1 text-xs font-bold underline">history ({r.submissions}) {open ? '▴' : '▾'}</button>}
        </td>
      </tr>
      {open && (
        <tr className="bg-cream/40">
          <td colSpan={13} className="px-4 py-2">
            <ul className="space-y-1 text-xs">
              {history.map((h, i) => (
                <li key={h.id} className="flex flex-wrap items-center gap-3">
                  <span className={i === 0 ? 'font-bold' : 'opacity-70'}>{i === 0 ? 'CURRENT' : 'older'}</span>
                  <span>{time(h.ts)}</span><span>{h.evaluator} ({h.panel})</span>
                  <span className="font-mono">[{h.c.join(', ')}] = {h.total}</span>
                  {h.remarks && <span className="italic opacity-70">“{h.remarks}”</span>}
                  <button disabled={busy} onClick={() => onDeleteOne(h)} className="font-bold text-red underline">delete</button>
                </li>
              ))}
              <li><button disabled={busy} onClick={onClear} className="mt-1 font-bold text-red underline">Remove all submissions (team back to unscored)</button></li>
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

function EditScore({ row, criteria, busy, onClose, onSave }: { row: SheetRow; criteria: Criterion[]; busy: boolean; onClose: () => void; onSave: (c: number[], remarks: string) => void }) {
  const [marks, setMarks] = useState<(number | null)[]>(row.score ? row.score.c.slice(0, 6) : Array(6).fill(null));
  const [remarks, setRemarks] = useState(row.score?.remarks ?? '');
  const complete = marks.every((m) => m !== null);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <div className="nb-card w-full max-w-lg space-y-4 p-6">
        <h2 className="font-display text-3xl uppercase leading-none">{row.score ? 'Correct' : 'Enter'} {row.id}</h2>
        <p className="text-sm">{row.name} · {row.track}. Saved as a new submission by &quot;ADMIN (correction)&quot;; earlier ones stay in the history.</p>
        {marks.map((m, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-24 truncate text-xs font-bold" title={criteria[i]?.title}>C{i + 1} · {criteria[i]?.weight ?? 0}%</span>
            <div className="grid flex-1 grid-cols-11 gap-1">
              {Array.from({ length: 11 }, (_, v) => (
                <button key={v} onClick={() => setMarks(marks.map((x, j) => (j === i ? v : x)))}
                  className={`border-2 border-ink py-0.5 font-display text-sm ${m === v ? 'bg-ink text-paper' : 'bg-field'}`}>{v}</button>
              ))}
            </div>
          </div>
        ))}
        <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Reason / remarks" className="w-full border-2 border-ink bg-field px-2 py-1.5 text-sm" />
        <div className="flex items-center gap-3">
          <span className="font-display text-3xl">{weightedTotal(marks, criteria.map((x) => x.weight))}<span className="text-base"> / 100</span></span>
          <button onClick={onClose} className="nb-btn ml-auto bg-paper">Cancel</button>
          <button disabled={busy || !complete} onClick={() => onSave(marks as number[], remarks)} className="nb-btn bg-green text-white">Save</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- links
function LinksImport({ stats, busy, onImport, setMsg }: {
  stats: State['stats']; busy: boolean; onImport: (csv: string, replace: boolean) => Promise<{ imported?: number; teams?: number; unknown?: string[] } | undefined>;
  setMsg: (m: Msg) => void;
}) {
  const [csv, setCsv] = useState('');
  const [replace, setReplace] = useState(false);
  return (
    <section className="nb-card space-y-3 p-4">
      <h2 className="nb-label">GitHub repo links · {stats.links} saved</h2>
      <p className="text-sm">PPTs come from the Round 1 submissions already. Here you only add each team&apos;s <b>GitHub repo</b>. Paste or upload a CSV with two columns, <code>Team ID,GitHub</code>. Team IDs like <code>DQ3-034</code>, <code>34</code> or <code>dq3-34</code> all work.</p>
      <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} className="text-sm" />
      <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={6} placeholder={'Team ID,GitHub\nDQ3-001,https://github.com/…\nDQ3-002,https://github.com/…'}
        className="w-full border-2 border-ink bg-field p-2 font-mono text-xs" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace all existing links</label>
      <button disabled={busy || !csv.trim()} className="nb-btn bg-blue text-white"
        onClick={async () => {
          const r = await onImport(csv, replace);
          if (r) setMsg({ text: `Imported ${r.imported} links for ${r.teams} teams${r.unknown?.length ? ` · unknown: ${r.unknown.join(', ')}` : ''}` });
        }}>Import links</button>
    </section>
  );
}
