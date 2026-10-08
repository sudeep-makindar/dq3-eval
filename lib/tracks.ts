/** Colour per problem statement, used on chips, tokens and the LED board. */
export const TRACK_STYLE: Record<string, { bg: string; fg: string }> = {
  DQCL: { bg: 'var(--color-red)', fg: '#fff' },
  DQBH: { bg: 'var(--color-mustard)', fg: '#141414' },
  DQPS: { bg: 'var(--color-green)', fg: '#fff' },
  DQNM: { bg: 'var(--color-blue)', fg: '#fff' },
  DQWL: { bg: 'var(--color-sage)', fg: '#141414' },
};
export const trackStyle = (code: string) => TRACK_STYLE[code] ?? { bg: '#888', fg: '#141414' };

/** Google Drive "open?id=" / "file/d/…/view" links → embeddable preview URL. */
export function drivePreview(url: string) {
  const m = url.match(/[?&]id=([\w-]+)/) || url.match(/\/d\/([\w-]+)/);
  return m && /drive\.google\.com|docs\.google\.com/.test(url) ? `https://drive.google.com/file/d/${m[1]}/preview` : null;
}
