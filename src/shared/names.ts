// Free-text names (candidate nicknames, nominee names, party names) with an all-ages filter.
// Shared so the client can pre-check while typing; the server is the authority (it re-cleans and re-checks).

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

export type NameProblem = 'empty' | 'long' | 'link' | 'mention' | 'slur' | 'profanity';

const LINK = [
  /[a-z][a-z0-9+.-]*:\/\//i, // scheme://
  /\bwww\./i,
  /(\.|\[\.\]|\(\.\)|。|．|\bdot)\s*(com|net|org|io|gg|xyz|tw|cn|co|me|ly|app|dev|link|site|shop|ru|uk|info|biz|tv|be|to|cc|us|jp|hk)\b/i,
  /discord|t\.me|telegram|bit\.ly|tinyurl|onlyfans/i,
];
const MENTION = [/@/, /(^|[^a-z0-9])\/?(u|r|user)\/[a-z0-9_-]/i];

// Folded comparison: lowercase, leetspeak → letters, drop everything that is not a letter or CJK.
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g' };
const fold = (s: string) =>
  s.toLowerCase().replace(/[0-9!|@$]/g, (ch) => LEET[ch] ?? ch).replace(/[^a-z\u3400-\u9fff\uf900-\ufaff]/g, '');
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

// Player free text has NO political restrictions (user decision 2026-12-01): real politicians, parties, history,
// satire and memes are all allowed (習近平, 國民黨, KMT, Putin, 8964, 坦克人, 小熊維尼 …). Default / random names stay fictional.
// Blocked: links, mentions (above), ethnic & identity slurs, and a light list of severe sexual / profane terms.

// Slurs, matched anywhere in the folded text (long enough not to hit normal words).
const SLUR_SUBSTR = ['nigg', 'faggot', 'retard', 'wetback', 'tranny', '尼哥', '黑鬼', '支那', '台巴子', '阿六仔'];
// Short slurs, whole words only (so "Spicy", "Raccoon" are fine).
const SLUR_WORDS = ['fag', 'chink', 'gook', 'kike', 'spic', 'coon'];
// Severe profanity / sexual content only (mild swearing such as shit, damn, 靠北, 白痴 is allowed).
const SEVERE_SUBSTR = [
  'fuck', 'fuk', 'fck', 'cunt', 'motherf', 'cocksuck', 'blowjob', 'porn', 'hentai', 'dildo', 'pedophil', 'molest', 'killyourself',
  '幹你', '幹妳', '干你', '操你', '操妳', '肏', '屄', '機掰', '雞掰', '鸡掰', '機八', '雞巴', '鸡巴', '懶叫', '卵叫', '強姦', '强奸', '性交', '做愛', '做爱',
];
const SEVERE_WORDS = ['cum', 'rape', 'raped', 'rapist', 'pedo', 'kys'];

/** Why a (cleaned) name is not allowed, or null if it is fine. */
export const nameProblem = (name: string): NameProblem | null => {
  const s = cleanName(name);
  if (!s) return 'empty';
  if ([...s].length > MAX_NAME_LEN) return 'long';
  if (LINK.some((re) => re.test(s))) return 'link';
  if (MENTION.some((re) => re.test(s))) return 'mention';
  const f = fold(s);
  const w = words(s);
  if (SLUR_SUBSTR.some((b) => f.includes(b)) || w.some((x) => SLUR_WORDS.includes(x))) return 'slur';
  if (SEVERE_SUBSTR.some((b) => f.includes(b)) || w.some((x) => SEVERE_WORDS.includes(x))) return 'profanity';
  return null;
};
