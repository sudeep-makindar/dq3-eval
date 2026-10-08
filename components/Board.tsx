'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { trackStyle } from '@/lib/tracks';

type Card = { id: string; name: string; track: string } | null;
type PanelQ = { id: string; name: string; open: boolean; paused: boolean; note: string; current: Card; next: Card; done: number; total: number };
type BoardData = { venue: string; panels: PanelQ[]; note: string };

const POLL_MS = 3000;

/** Full-screen LED view for one room: one tile per panel with "now presenting" and "get ready". */
export function Board({ room }: { room: string }) {
  const [data, setData] = useState<BoardData | null>(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`/api/board/${room}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => { if (live) { setData(d); setOffline(false); } })
        .catch(() => live && setOffline(true));
    const tick = () => setNow(new Date());
    const first = setTimeout(() => { load(); tick(); }, 0);
    const t = setInterval(load, POLL_MS);
    const c = setInterval(tick, 1000);
    return () => { live = false; clearTimeout(first); clearInterval(t); clearInterval(c); };
  }, [room]);

  const count = data?.panels.length ?? 0;
  const cols = count <= 1 ? 1 : count === 2 || count === 4 ? 2 : 3;

  return (
    <main className="poster-bg flex h-screen w-screen flex-col gap-[3vh] overflow-hidden p-[3vh]">
      <header className="flex items-center gap-[2vw]">
        <div className="flex items-end gap-[0.6vw] font-display uppercase leading-none" aria-label="Data Quest 3.0">
          {[['Data', 'bg-red'], ['Quest', 'bg-mustard'], ['3.0', 'bg-sage']].map(([w, bg]) => (
            <span key={w} className={`${bg} border-[0.5vh] border-ink px-[0.8vh] text-[5vh] shadow-[0.6vh_0.6vh_0_0_var(--color-shadow)]`}>{w}</span>
          ))}
        </div>
        <span className="border-[0.5vh] border-ink bg-ink px-[1.2vh] py-[0.4vh] font-display text-[3vh] uppercase tracking-wider text-paper">
          Round 2 · Live queue
        </span>
        <div className="ml-auto flex items-center gap-[1.5vw]">
          {offline && <span className="border-[0.4vh] border-ink bg-red px-[1vh] text-[2vh] font-bold text-white">Reconnecting…</span>}
          <span className="font-display text-[4vh] tabular-nums">{now?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="border-[0.5vh] border-ink bg-paper px-[1.5vh] font-display text-[7vh] leading-[1.1] shadow-[0.8vh_0.8vh_0_0_var(--color-shadow)]">
            {data?.venue ?? `AB3 ${room}`}
          </span>
        </div>
      </header>

      {data?.note && (
        <div className="flex items-center gap-[1.5vh] border-[0.5vh] border-ink bg-mustard px-[2vh] py-[1vh] text-[#141414] shadow-[0.6vh_0.6vh_0_0_var(--color-shadow)]">
          <span className="font-display text-[3.2vh] uppercase">📣</span>
          <span className="font-display text-[3.6vh] uppercase leading-tight">{data.note}</span>
        </div>
      )}

      {!data ? (
        <div className="grid flex-1 place-items-center font-display text-[6vh] uppercase">Loading queue…</div>
      ) : count === 0 ? (
        <div className="grid flex-1 place-items-center font-display text-[5vh] uppercase">{data.note ? '' : 'No panels in this room'}</div>
      ) : (
        <section className={`mx-auto grid min-h-0 w-full flex-1 gap-[3vw] ${count === 1 ? 'max-w-[60vw]' : ''}`}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {data.panels.map((p) => <PanelTile key={p.id} p={p} compact={count > 3} />)}
        </section>
      )}
    </main>
  );
}

function PanelTile({ p, compact }: { p: PanelQ; compact: boolean }) {
  const big = compact ? 'text-[7vh]' : 'text-[11vh]';
  return (
    <div className={`flex min-h-0 flex-col overflow-hidden rounded-[3vh] border-[0.6vh] border-ink bg-paper shadow-[1.2vh_1.2vh_0_0_var(--color-shadow)] ${p.open ? '' : 'opacity-50 grayscale'}`}>
      <div className="flex items-center justify-between border-b-[0.6vh] border-ink bg-ink px-[2.5vh] py-[1.2vh] text-paper">
        <span className="font-display text-[4.2vh] uppercase leading-none">{p.name}</span>
        <span className="font-display text-[2.8vh]">{p.done}/{p.total} done</span>
      </div>

      {!p.open ? (
        <div className="grid flex-1 place-items-center font-display text-[6vh] uppercase">Panel closed</div>
      ) : p.paused ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-[2vh] p-[3vh] text-center">
          <motion.span className="font-display text-[9vh] uppercase leading-none"
            animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 2.4, repeat: Infinity }}>⏸ Paused</motion.span>
          <span className="text-[3.4vh] font-bold leading-tight">{p.note || 'Back soon. Please stay nearby.'}</span>
          {p.current && <span className="text-[2.6vh] opacity-70">Up first when we resume: <b>{p.current.id}</b> · {p.current.name}</span>}
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-[2.2vh] p-[2.2vh]">
          {/* NOW PRESENTING */}
          <div className="relative flex flex-[1.6] flex-col">
            <span className="mb-[1vh] self-start border-[0.4vh] border-ink bg-red px-[1.2vh] py-[0.3vh] font-display text-[2.6vh] uppercase tracking-wider text-white">
              Now presenting
            </span>
            <AnimatePresence mode="wait" initial={false}>
              {p.current ? (
                <motion.div key={p.current.id}
                  initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="flex flex-1 flex-col justify-center rounded-[2vh] border-[0.6vh] border-ink px-[2.5vh] py-[1.5vh] shadow-[0.8vh_0.8vh_0_0_var(--color-shadow)]"
                  style={{ background: trackStyle(p.current.track).bg, color: trackStyle(p.current.track).fg }}>
                  <div className={`font-display leading-none ${big}`}>{p.current.id}</div>
                  <div className="truncate text-[3.6vh] font-bold leading-tight">{p.current.name}</div>
                </motion.div>
              ) : (
                <motion.div key="done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                  className="grid flex-1 place-items-center rounded-[2vh] border-[0.6vh] border-ink bg-green font-display text-[7vh] uppercase text-white">
                  All done ✓
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* GET READY */}
          <div className="flex flex-1 flex-col">
            <span className="mb-[1vh] self-start border-[0.4vh] border-ink bg-mustard px-[1.2vh] py-[0.3vh] font-display text-[2.6vh] uppercase tracking-wider">
              Get ready
            </span>
            <AnimatePresence mode="wait" initial={false}>
              {p.next ? (
                <motion.div key={p.next.id}
                  initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
                  className="flex flex-1 items-center gap-[2vh] rounded-[2vh] border-[0.5vh] border-dashed border-ink bg-field/70 px-[2.5vh] py-[1.2vh]">
                  <span className="h-full w-[1.2vh] shrink-0 rounded-full border-[0.3vh] border-ink" style={{ background: trackStyle(p.next.track).bg }} />
                  <div className="min-w-0">
                    <div className={`font-display leading-none ${compact ? 'text-[5vh]' : 'text-[7vh]'}`}>{p.next.id}</div>
                    <div className="truncate text-[2.6vh] font-bold">{p.next.name}</div>
                    <motion.div className="text-[2.1vh] font-bold"
                      animate={{ opacity: [0.55, 1, 0.55] }} transition={{ duration: 1.8, repeat: Infinity }}>
                      Be ready for the challenge, guys! 🚀
                    </motion.div>
                  </div>
                </motion.div>
              ) : (
                <div className="grid flex-1 place-items-center rounded-[2vh] border-[0.5vh] border-dashed border-ink/40 font-display text-[3vh] uppercase text-ink/40">
                  {p.current ? 'Last team' : '—'}
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
      {p.open && !p.paused && p.note && (
        <div className="border-t-[0.6vh] border-ink bg-mustard px-[2.5vh] py-[1vh] text-[2.8vh] font-bold leading-tight text-[#141414]">📣 {p.note}</div>
      )}
    </div>
  );
}
