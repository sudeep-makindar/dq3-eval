/** Colour per problem statement, used on chips, tokens and the LED board. */
export const TRACK_STYLE: Record<string, { bg: string; fg: string }> = {
  DQCL: { bg: 'var(--color-red)', fg: '#fff' },
  DQBH: { bg: 'var(--color-mustard)', fg: 'var(--color-ink)' },
  DQPS: { bg: 'var(--color-green)', fg: '#fff' },
  DQNM: { bg: 'var(--color-blue)', fg: '#fff' },
  DQWL: { bg: 'var(--color-sage)', fg: 'var(--color-ink)' },
};
export const trackStyle = (code: string) => TRACK_STYLE[code] ?? { bg: '#ddd', fg: 'var(--color-ink)' };

/** Google Drive "open?id=" / "file/d/…/view" links → embeddable preview URL. */
export function drivePreview(url: string) {
  const m = url.match(/[?&]id=([\w-]+)/) || url.match(/\/d\/([\w-]+)/);
  return m && /drive\.google\.com|docs\.google\.com/.test(url) ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
}
