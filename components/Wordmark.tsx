/** "DATA / QUEST / 3.0" stacked blocks, as on the poster. */
export function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'text-lg px-1.5', md: 'text-3xl px-2', lg: 'text-6xl px-3' }[size];
  const shadow = size === 'lg' ? 'shadow-[6px_6px_0_0_var(--color-shadow)]' : 'shadow-[3px_3px_0_0_var(--color-shadow)]';
  return (
    <div className="inline-flex items-end gap-1.5 font-display uppercase leading-none" aria-label="Data Quest 3.0">
      <span className={`${s} ${shadow} border-[3px] border-ink bg-red text-ink`}>Data</span>
      <span className={`${s} ${shadow} border-[3px] border-ink bg-mustard text-ink`}>Quest</span>
      <span className={`${s} ${shadow} border-[3px] border-ink bg-sage text-ink`}>3.0</span>
    </div>
  );
}
