'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Wordmark } from './Wordmark';
import { ThemeToggle } from './ThemeToggle';
import { drivePreview, trackStyle } from '@/lib/tracks';
import { weightedTotal } from '@/lib/score';
import type { Criterion, Link, Member, Round1, Score, Team, TeamStatus, Track } from '@/lib/types';

type QueueRow = { id: string; name: string; track: string; status: TeamStatus; total: number | null; absences: number };
type PanelData = {
  evaluator: string;
  panel: { id: string; name: string; venue: string; open: boolean; paused: boolean; note: string };
  current: string | null;
  done: number;
  total: number;
  queue: QueueRow[];
  allTeams: { id: string; name: string; track: string; venue: string; scored: boolean }[];
};
type TeamData = {
  team: Team; members: Member[]; r1: Round1 | null; links: Link[]; track: Track;
  criteria: Criterion[]; score: Score | null; panel: string | null;
};

const POLL_MS = 8000;
const STATUS_STYLE: Record<TeamStatus, string> = {
  current: 'bg-red text-white',
  next: 'bg-mustard',
  waiting: 'bg-paper',
  absent: 'bg-paper opacity-50 line-through',
  noshow: 'bg-paper opacity-40 line-through',
  done: 'bg-sage/60',
};
const STATUS_LABEL: Record<TeamStatus, string> = { current: 'Now', next: 'Next', waiting: '', absent: 'Absent', noshow: 'No-show', done: '✓' };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw Object.assign(new Error('logged-out'), { status: 401 });
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

export function Dashboard() {
  const router = useRouter();
  const [panel, setPanel] = useState<PanelData | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [team, setTeam] = useState<TeamData | null>(null);
  const [marks, setMarks] = useState<(number | null)[]>(Array(6).fill(null));
  const [remarks, setRemarks] = useState('');
  const [tab, setTab] = useState<'queue' | 'all'>('queue');
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const firstLoad = useRef(true);

  const onError = useCallback((e: unknown) => {
    if ((e as { status?: number }).status === 401) router.replace('/evaluator');
    else setToast({ text: (e as Error).message, bad: true });
  }, [router]);

  const loadPanel = useCallback(async () => {
    try {
      const p = await api<PanelData>('/api/panel');
      setPanel(p);
      if (firstLoad.current) {
        firstLoad.current = false;
        setSelected(p.current ?? p.queue[0]?.id ?? p.allTeams[0]?.id ?? null);
      }
      return p;
    } catch (e) {
      onError(e);
      return null;
    }
  }, [onError]);

  useEffect(() => {
    const first = setTimeout(loadPanel, 0);
    const t = setInterval(loadPanel, POLL_MS);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [loadPanel]);

  useEffect(() => {
    if (!selected) return;
    let live = true;
    api<TeamData>(`/api/team/${encodeURIComponent(selected)}`)
      .then((t) => {
        if (!live) return;
        setTeam(t);
        setMarks(t.score ? t.score.c.slice(0, 6) : Array(6).fill(null));
        setRemarks(t.score?.remarks ?? '');
      })
      .catch(onError);
    return () => {
      live = false;
    };
  }, [selected, onError]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function submit() {
    if (!team || marks.some((m) => m === null)) return;
    setSaving(true);
    try {
      await api('/api/score', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: team.team.id, c: marks, remarks }),
      });
      const total = weightedTotal(marks, team.criteria.map((c) => c.weight));
      setToast({ text: `Saved ${team.team.id} · ${total}/100` });
      setConfirm(false);
      const p = await loadPanel();
      // move straight on to whoever is now presenting for this panel
      if (p?.current && p.current !== team.team.id) setSelected(p.current);
      else setTeam({ ...team, score: { ...(team.score as Score), c: marks as number[], total, remarks, ts: new Date().toISOString(), panel: p?.panel.id ?? '', evaluator: p?.evaluator ?? '', teamId: team.team.id } });
    } catch (e) {
      onError(e);
    } finally {
      setSaving(false);
    }
  }

  async function queueAction(action: 'ABSENT' | 'RETURN') {
    if (!team) return;
    try {
      await api('/api/queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ teamId: team.team.id, action }) });
      const p = await loadPanel();
      const now = p?.queue.find((q) => q.id === team.team.id)?.status;
      setToast({ text: action === 'RETURN' ? `${team.team.id} is back in the queue`
        : now === 'noshow' ? `${team.team.id} absent again: marked no-show` : `${team.team.id} moved to the end of the queue (called again at the end)` });
      if (action === 'ABSENT' && p?.current) setSelected(p.current);
    } catch (e) {
      onError(e);
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    router.replace('/evaluator');
  }

  if (!panel) return <div className="min-h-screen grid place-items-center font-display text-3xl uppercase">Loading panel…</div>;

  const shown = team && team.team.id === selected ? team : null; // null while the picked team loads
  const myRow = team ? panel.queue.find((q) => q.id === team.team.id) : undefined;
  const total = weightedTotal(marks, team ? team.criteria.map((c) => c.weight) : []);
  const complete = marks.every((m) => m !== null);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* header */}
      <header className="flex items-center gap-4 border-b-[3px] border-ink bg-paper px-4 py-2.5">
        <Wordmark size="sm" />
        <span className="nb-label hidden lg:inline">Round 2 · Evaluation</span>
        <div className="ml-auto flex items-center gap-3">
          {!panel.panel.open && <span className="nb-chip bg-red text-sm text-white">Panel closed by admin</span>}
          <span className="nb-chip bg-ink text-paper text-sm">{panel.panel.name} · {panel.panel.venue}</span>
          <span className="hidden text-sm font-bold md:inline">{panel.evaluator}</span>
          <span className="nb-chip bg-sage text-sm">{panel.done}/{panel.total} done</span>
          <ThemeToggle />
          <button onClick={logout} className="nb-btn bg-paper py-1 text-sm">Log out</button>
        </div>
      </header>
      {(panel.panel.paused || panel.panel.note) && (
        <div className={`border-b-[3px] border-ink px-4 py-2 text-sm font-bold ${panel.panel.paused ? 'bg-mustard text-[#141414]' : 'bg-blue text-white'}`}>
          {panel.panel.paused && <span className="mr-2 font-display text-base uppercase">⏸ Panel paused by admin.</span>}
          {panel.panel.note && <span>📣 {panel.panel.note}</span>}
          {panel.panel.paused && !panel.panel.note && <span>The board shows &quot;Paused&quot;. You can still finish and submit scores.</span>}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[230px_minmax(0,1fr)] gap-4 p-4">
        {/* sidebar */}
        <aside className="nb-card flex min-h-0 flex-col">
          <div className="grid grid-cols-2 border-b-[3px] border-ink">
            {(['queue', 'all'] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`nb-label py-2 ${tab === t ? 'bg-ink text-paper' : 'bg-paper'}`}>
                {t === 'queue' ? 'My queue' : 'All teams'}
              </button>
            ))}
          </div>
          {tab === 'all' && (
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ID or name"
              className="m-2 border-2 border-ink bg-field px-2 py-1.5 text-sm outline-none" />
          )}
          <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
            {tab === 'queue'
              ? panel.queue.map((q) => (
                  <li key={q.id}>
                    <button onClick={() => setSelected(q.id)}
                      className={`flex w-full items-center gap-2 border-2 border-ink px-2 py-1.5 text-left text-sm ${STATUS_STYLE[q.status]} ${selected === q.id ? 'shadow-[3px_3px_0_0_var(--color-shadow)] -translate-y-px' : ''}`}>
                      <span className="font-display text-base">{q.id.slice(-3)}</span>
                      <span className="min-w-0 flex-1 truncate">{q.name}</span>
                      <span className="text-[10px] font-bold uppercase">{q.status === 'done' ? q.total : STATUS_LABEL[q.status]}</span>
                    </button>
                  </li>
                ))
              : panel.allTeams
                  .filter((t) => `${t.id} ${t.name}`.toLowerCase().includes(search.toLowerCase()))
                  .map((t) => (
                    <li key={t.id}>
                      <button onClick={() => setSelected(t.id)}
                        className={`flex w-full items-center gap-2 border-2 border-ink px-2 py-1.5 text-left text-sm ${t.scored ? 'bg-sage/60' : 'bg-paper'} ${selected === t.id ? 'shadow-[3px_3px_0_0_var(--color-shadow)]' : ''}`}>
                        <span className="font-display text-base">{t.id.slice(-3)}</span>
                        <span className="min-w-0 flex-1 truncate">{t.name}</span>
                        <span className="h-3 w-3 shrink-0 border border-ink" style={{ background: trackStyle(t.track).bg }} title={t.track} />
                      </button>
                    </li>
                  ))}
          </ul>
        </aside>

        {/* team workspace */}
        {!shown ? (
          <section className="nb-card grid place-items-center font-display text-2xl uppercase">{selected ? 'Loading team…' : 'Pick a team'}</section>
        ) : (
          <section className="flex min-h-0 flex-col gap-4">
            <TeamHeader team={shown} status={myRow?.status} absences={myRow?.absences ?? 0} onAbsent={() => queueAction('ABSENT')} onReturn={() => queueAction('RETURN')} />
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,0.95fr)] gap-4">
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto pb-2 pr-1">
                <MembersCard members={shown.members} />
                <PreviewCard team={shown} />
              </div>
              <div className="min-h-0 overflow-y-auto pb-2 pr-1">
                <ScoreCard team={shown} marks={marks} setMarks={setMarks} remarks={remarks} setRemarks={setRemarks}
                  total={total} complete={complete} onSubmit={() => setConfirm(true)} />
              </div>
              <div className="flex min-h-0 flex-col gap-4 overflow-y-auto pb-2 pr-1">
                <Round1Card r1={shown.r1} />
                <LinksCard team={shown} />
                <ProblemCard track={shown.track} />
              </div>
            </div>
          </section>
        )}
      </div>

      {confirm && team && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4" role="dialog" aria-modal="true">
          <div className="nb-card w-full max-w-md space-y-4 p-6">
            <h2 className="font-display text-3xl uppercase leading-none">Submit {team.team.id}?</h2>
            <p className="font-bold">{team.team.name}</p>
            <ul className="space-y-1 text-sm">
              {team.criteria.map((c, i) => (
                <li key={c.no} className="flex justify-between border-b border-ink/20 py-1">
                  <span>C{c.no} · {c.title} ({c.weight}%)</span><b>{marks[i]}/10</b>
                </li>
              ))}
            </ul>
            <p className="font-display text-4xl">{total}<span className="text-xl"> / 100</span></p>
            <div className="flex gap-3">
              <button onClick={() => setConfirm(false)} className="nb-btn flex-1 bg-paper">Back</button>
              <button onClick={submit} disabled={saving} className="nb-btn flex-1 bg-green text-white">{saving ? 'Saving…' : 'Confirm'}</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 border-[3px] border-ink px-5 py-3 font-bold shadow-[5px_5px_0_0_var(--color-shadow)] ${toast.bad ? 'bg-red text-white' : 'bg-mustard'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}

function TrackChip({ code }: { code: string }) {
  const s = trackStyle(code);
  return <span className="nb-chip" style={{ background: s.bg, color: s.fg }}>{code}</span>;
}

function TeamHeader({ team, status, absences, onAbsent, onReturn }: { team: TeamData; status?: TeamStatus; absences: number; onAbsent: () => void; onReturn: () => void }) {
  return (
    <div className="nb-card flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
      <span className="font-display text-4xl leading-none">{team.team.id}</span>
      <span className="text-2xl font-bold">{team.team.name}</span>
      <TrackChip code={team.team.track} />
      <span className="nb-chip bg-paper">{team.team.venue}</span>
      <span className="nb-chip bg-paper">{team.team.size} members</span>
      <div className="ml-auto flex items-center gap-3">
        {status && status !== 'waiting' && (
          <span className={`nb-chip text-sm ${STATUS_STYLE[status]}`}>{status === 'current' ? 'Now presenting' : status === 'absent' ? 'Absent · called again at the end' : STATUS_LABEL[status]}</span>
        )}
        {(status === 'current' || status === 'next' || status === 'waiting') && (
          absences > 0
            ? <button onClick={onAbsent} className="nb-btn bg-red py-1 text-sm text-white" title="Absent at the second call too: take it out of the queue">Absent again → no-show</button>
            : <button onClick={onAbsent} className="nb-btn bg-paper py-1 text-sm" title="Team not here: move it to the end of your queue">Mark absent</button>
        )}
        {(status === 'absent' || status === 'noshow') && <button onClick={onReturn} className="nb-btn bg-mustard py-1 text-sm">Back in queue</button>}
      </div>
    </div>
  );
}

function Card({ title, children, accent = 'var(--color-ink)' }: { title: string; children: React.ReactNode; accent?: string }) {
  return (
    <div className="nb-card">
      <h3 className="nb-label border-b-[3px] border-ink px-3 py-1.5" style={{ boxShadow: `inset 6px 0 0 ${accent}` }}>{title}</h3>
      <div className="p-3">{children}</div>
    </div>
  );
}

function MembersCard({ members }: { members: Member[] }) {
  return (
    <Card title={`Team · ${members.length}`} accent="var(--color-green)">
      <ul className="divide-y-2 divide-ink/15">
        {members.map((m) => (
          <li key={`${m.name}-${m.reg}`} className="py-2 text-sm">
            <div className="flex items-center gap-2">
              <b className="truncate">{m.name}</b>
              {/leader/i.test(m.role) && <span className="nb-chip bg-mustard text-[10px]">Leader</span>}
            </div>
            <div className="truncate text-ink/70">{m.reg} · {m.college}</div>
            <div className="truncate text-ink/70">{m.phone} · {m.email}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PreviewCard({ team }: { team: TeamData }) {
  const finalPpt = team.links.find((l) => /ppt|deck|slide|presentation/i.test(l.label));
  const url = finalPpt?.url || team.r1?.ppt || '';
  const embed = url ? drivePreview(url) : null;
  return (
    <Card title={finalPpt ? finalPpt.label : 'PPT'} accent="var(--color-blue)">
      {embed ? (
        <iframe src={embed} className="aspect-[16/10] w-full border-2 border-ink bg-field" allow="autoplay" title="PPT preview" />
      ) : (
        <p className="text-sm">{url ? 'Preview not available for this link.' : 'No PPT submitted.'}</p>
      )}
      {url && <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-bold underline">Open in new tab ↗</a>}
    </Card>
  );
}

function ScoreCard(props: {
  team: TeamData; marks: (number | null)[]; setMarks: (m: (number | null)[]) => void;
  remarks: string; setRemarks: (r: string) => void; total: number; complete: boolean; onSubmit: () => void;
}) {
  const { team, marks, setMarks, remarks, setRemarks, total, complete, onSubmit } = props;
  const set = (i: number, v: number) => setMarks(marks.map((m, j) => (j === i ? v : m)));
  return (
    <div className="nb-card">
      <div className="flex items-center justify-between border-b-[3px] border-ink bg-ink px-4 py-2 text-paper">
        <h3 className="font-display text-xl uppercase tracking-wide">Round 2 scoring</h3>
        <span className="font-display text-3xl">{total}<span className="text-base"> / 100</span></span>
      </div>
      {team.score && (
        <p className="border-b-[3px] border-ink bg-sage/60 px-4 py-2 text-sm">
          Submitted <b>{team.score.total}/100</b> by {team.score.evaluator} ({team.score.panel}) at{' '}
          {new Date(team.score.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Submitting again replaces it.
        </p>
      )}
      <ol className="divide-y-2 divide-ink/15">
        {team.criteria.map((c, i) => (
          <li key={c.no} className="space-y-1.5 px-4 py-2.5">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-lg">C{c.no}</span>
              <b className="flex-1">{c.title}</b>
              {c.kind === 'Bonus' && <span className="nb-chip bg-mustard text-[10px]">Bonus</span>}
              <span className="nb-chip bg-ink text-paper">{c.weight}%</span>
              <span className="font-display text-2xl">{marks[i] ?? '–'}</span>
            </div>
            <p className="text-xs text-ink/70">{c.desc}</p>
            <div className="grid grid-cols-11 gap-1" role="radiogroup" aria-label={`${c.title} mark`}>
              {Array.from({ length: 11 }, (_, v) => (
                <button key={v} role="radio" aria-checked={marks[i] === v} onClick={() => set(i, v)}
                  className={`border-2 border-ink py-1 font-display text-base transition-transform ${marks[i] === v ? 'bg-ink text-paper -translate-y-0.5 shadow-[2px_2px_0_0_var(--color-red)]' : 'bg-field hover:bg-mustard'}`}>
                  {v}
                </button>
              ))}
            </div>
          </li>
        ))}
        {team.criteria.length === 0 && <li className="px-4 py-3 text-sm">No criteria set for {team.team.track} yet (Criteria tab).</li>}
      </ol>
      <div className="sticky bottom-0 space-y-3 border-t-[3px] border-ink bg-paper px-4 py-3">
        <label className="block space-y-1">
          <span className="nb-label">Remarks (optional)</span>
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={1}
            className="w-full border-2 border-ink bg-field px-2 py-1.5 text-sm outline-none" />
        </label>
        <button onClick={onSubmit} disabled={!complete || team.criteria.length !== 6} className="nb-btn w-full bg-green py-3 text-2xl text-white">
          {complete ? (team.score ? 'Update scores' : 'Submit scores') : `Mark all 6 criteria (${marks.filter((m) => m !== null).length}/6)`}
        </button>
      </div>
    </div>
  );
}

function Round1Card({ r1 }: { r1: Round1 | null }) {
  return (
    <Card title="Round 1" accent="var(--color-mustard)">
      {r1 && r1.total !== null ? (
        <div className="space-y-2">
          <div className="grid grid-cols-6 gap-1 text-center">
            {r1.c.map((v, i) => (
              <div key={i} className="border-2 border-ink bg-field">
                <div className="border-b-2 border-ink text-[10px] font-bold">C{i + 1}</div>
                <div className="font-display text-lg">{v ?? '–'}</div>
              </div>
            ))}
          </div>
          <div className="flex items-baseline justify-between">
            <span className="nb-label">Total</span>
            <span className="font-display text-3xl">{r1.total}<span className="text-base"> / 60</span></span>
          </div>
        </div>
      ) : (
        <p className="text-sm">Not evaluated in Round 1.</p>
      )}
    </Card>
  );
}

function LinksCard({ team }: { team: TeamData }) {
  const items = [
    ...team.links.map((l) => ({ label: l.label, url: l.url })),
    ...(team.r1?.ppt ? [{ label: 'PPT', url: team.r1.ppt }] : []),
  ];
  return (
    <Card title="Links" accent="var(--color-red)">
      {items.length ? (
        <ul className="space-y-2">
          {items.map((l) => (
            <li key={l.label + l.url}>
              <a href={l.url} target="_blank" rel="noreferrer"
                className="flex items-center justify-between border-2 border-ink bg-field px-3 py-2 text-sm font-bold hover:bg-mustard">
                <span>{l.label}</span><span aria-hidden>↗</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">No links submitted yet.</p>
      )}
    </Card>
  );
}

function ProblemCard({ track }: { track: Track }) {
  return (
    <Card title="Problem statement" accent={trackStyle(track.code).bg}>
      <div className="space-y-2">
        <TrackChip code={track.code} />
        <p className="font-bold leading-snug">{track.title}</p>
        {track.pdf && (
          <>
            <iframe src={`${track.pdf}#view=FitH&toolbar=0`} className="h-56 w-full border-2 border-ink bg-field" title={`${track.code} problem statement`} />
            <a href={track.pdf} target="_blank" rel="noreferrer" className="text-sm font-bold underline">Open full PDF ↗</a>
          </>
        )}
      </div>
    </Card>
  );
}
