// Free-text names (candidate nicknames, nominee names, party names) and custom policies.
// Only basic sanity limits (empty / too long). No word filter. Text is always rendered as plain text, never HTML.

export const MAX_NAME_LEN = 40; // counted in characters (code points), not bytes

/** Control chars, zero-width / joiner / bidi-override / variation selectors / invisible fillers. */
const INVISIBLE_RANGES: [number, number][] = [
  [0x0000, 0x001f], [0x007f, 0x009f], [0x00ad, 0x00ad], [0x034f, 0x034f], [0x061c, 0x061c], [0x115f, 0x1160],
  [0x17b4, 0x17b5], [0x180b, 0x180f], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x206f], [0x3164, 0x3164],
  [0xfe00, 0xfe0f], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff0, 0xfffb], [0xe0000, 0xe007f],
];
const isInvisible = (cp: number) => INVISIBLE_RANGES.some(([a, b]) => cp >= a && cp <= b);
const stripInvisible = (s: string) => [...s].filter((ch) => !isInvisible(ch.codePointAt(0)!)).join('');

/** NFKC (folds full-width / stylised letters), strip invisibles, collapse whitespace, trim. */
export const cleanName = (raw: string): string =>
  stripInvisible(String(raw ?? '').normalize('NFKC').replace(/\s+/g, ' '))
    .replace(/ {2,}/g, ' ')
    .trim();

export type NameProblem = 'empty' | 'long';

/** Basic sanity only (no content filter): empty after cleaning, or longer than `max` characters. */
export const textProblem = (raw: string, max: number): NameProblem | null => {
  const s = cleanName(raw);
  if (!s) return 'empty';
  if ([...s].length > max) return 'long';
  return null;
};
export const nameProblem = (name: string): NameProblem | null => textProblem(name, MAX_NAME_LEN);
