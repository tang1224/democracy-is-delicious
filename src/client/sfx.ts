/* t96u/t100u: tiny sound-effects helper + optional reveal BGM. Clips are CC0 files in public/sounds (see public/sounds/licenses/SOURCES.md).
 * - Web Audio: clips are fetched and decoded up-front, so a stamp is a buffer start (no network/decoder lag on the click).
 * - The AudioContext is created suspended and only resumed from a real user gesture (autoplay policies on iOS/Android/desktop).
 * - Same-origin files only (Devvit webviews block third-party URLs); nothing plays if the context cannot start.
 * - Mute is persisted in localStorage ('sfxMuted'); default is ON at a modest volume. */

export type Sfx = 'stamp' | 'stampBig' | 'flip' | 'select' | 'tap' | 'paper' | 'step' | 'whistle';

const FILES: Record<Sfx, string> = {
  stamp: 'stamp.mp3',
  stampBig: 'stamp_big.mp3',
  flip: 'flip.mp3',
  select: 'select.mp3',
  tap: 'tap.mp3',
  paper: 'paper.mp3',
  step: 'step.mp3',
  whistle: 'whistle.mp3',
};
/** Per-clip gain before the master volume (the whistle is a loud square wave; the stamp is the star). */
const GAIN: Record<Sfx, number> = { stamp: 1, stampBig: 1, flip: 0.45, select: 0.8, tap: 0.55, paper: 0.7, step: 0.45, whistle: 0.3 };
const MASTER = 0.5; // t94u/t99u: 50% (was 0.6)
const KEY = 'sfxMuted';

/** t100u: swap the reveal BGM by changing this one filename (file lives in public/sounds/). */
export const BGM_FILE = 'bgm_ladada.mp3'; // LaDaDa Guitar — Alex McCulloch (Pro Sensory), OGA, CC0 (user pick t104u)
const BGM_GAIN = 0.35; // 35% of the master bus
const BGM_FADE_IN = 0.5;
const BGM_FADE_OUT = 1;

type Ctor = typeof AudioContext;
const Ctx: Ctor | undefined = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const raw = new Map<Sfx, Promise<ArrayBuffer | null>>();
const bufs = new Map<Sfx, AudioBuffer>();
const listeners = new Set<() => void>();
let muted = ((): boolean => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
let started = false;
let bgmRaw: Promise<ArrayBuffer | null> | null = null;
let bgmBuf: AudioBuffer | null = null;
let bgmSrc: AudioBufferSourceNode | null = null;
let bgmGain: GainNode | null = null;
let bgmWanted = false;
let bgmStopping: ReturnType<typeof setTimeout> | null = null;

const bgmLog = (ev: string) => {
  try {
    const log = (window as unknown as { __sfx?: unknown[] }).__sfx;
    if (Array.isArray(log)) log.push(['bgm:' + ev, 1, Math.round(performance.now())]);
  } catch { /* ignore */ }
};

const decodeBgm = () => {
  if (!ctx || !bgmRaw || bgmBuf) return;
  const c = ctx;
  void bgmRaw.then((ab) => {
    if (!ab || bgmBuf) return;
    void c.decodeAudioData(ab.slice(0), (b) => { bgmBuf = b; if (bgmWanted) startBgm(); }, () => undefined);
  });
};

const running = () => ctx?.state === 'running';
const base = () => import.meta.env.BASE_URL;

const fetchAll = () => {
  for (const k of Object.keys(FILES) as Sfx[]) {
    if (raw.has(k)) continue;
    raw.set(k, fetch(`${base()}sounds/${FILES[k]}`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  }
  if (!bgmRaw) bgmRaw = fetch(`${base()}sounds/${BGM_FILE}`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
};
const decodeAll = () => {
  if (!ctx) return;
  const c = ctx;
  for (const [k, p] of raw) {
    if (bufs.has(k)) continue;
    void p.then((ab) => {
      if (!ab || bufs.has(k)) return;
      // callback form: older Safari has no promise-based decodeAudioData
      void c.decodeAudioData(ab.slice(0), (b) => { bufs.set(k, b); }, () => { /* unsupported/blocked: that clip stays silent */ });
    });
  }
  decodeBgm();
};

/** Call once at startup. Starts fetching the clips and arms the first-gesture unlock. */
export const initSfx = () => {
  if (started || !Ctx) return;
  started = true;
  fetchAll();
  try {
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = MASTER;
    master.connect(ctx.destination);
  } catch { ctx = null; return; }
  decodeAll();
  const unlock = () => {
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    decodeAll();
    if (ctx.state === 'running') {
      if (bgmWanted) startBgm();
      for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.removeEventListener(ev, unlock, true);
    }
  };
  for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(ev, unlock, true);
};

/** Pitch steps for the vote-calling paper rustle (a narrow range — paper shouldn't chipmunk; never harsh in a row). */
const PAPER_RATES = [0.94, 1, 1.06, 1.12, 0.97, 1.08];
let lastPaper = 0;
let paperStep = 0;
let lastStep = 0;

const start = (name: Sfx, opts: { rate?: number; gain?: number }) => {
  if (!ctx || !master) return;
  const buf = bufs.get(name);
  if (!buf) return;
  const now = performance.now();
  let rate = opts.rate ?? 1;
  if (name === 'paper') {
    if (now - lastPaper < 70) return; // throttle: never a machine-gun of rustles
    lastPaper = now;
    paperStep = (paperStep + 1 + Math.floor(Math.random() * 2)) % PAPER_RATES.length;
    rate *= PAPER_RATES[paperStep]! * (0.99 + Math.random() * 0.02);
  } else if (name === 'step') {
    if (now - lastStep < 160) return; // many walkers overlap; keep the patter soft
    lastStep = now;
    rate *= 0.92 + Math.random() * 0.16; // small cute pitch variation
  } else if (name === 'tap' || name === 'flip' || name === 'select') {
    rate *= 0.95 + Math.random() * 0.1; // tiny variation so repeats do not sound mechanical
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = GAIN[name] * (opts.gain ?? 1);
  src.connect(g).connect(master);
  src.start();
  if (name === 'stamp' || name === 'stampBig' || name === 'whistle') duckBgm();
  try {
    const log = (window as unknown as { __sfx?: unknown[] }).__sfx;
    if (Array.isArray(log)) log.push([name, +rate.toFixed(3), Math.round(performance.now())]);
  } catch { /* ignore */ }
};

export const play = (name: Sfx, opts: { rate?: number; gain?: number } = {}) => {
  if (muted || !ctx || !master) return;
  if (running()) { start(name, opts); return; }
  // first gesture: resume() is async, so start the clip when it resolves (but never as a stray sound long after the tap)
  const t0 = performance.now();
  void ctx.resume().then(() => { if (running() && performance.now() - t0 < 400 && !muted) start(name, opts); }).catch(() => undefined);
};

export const isMuted = () => muted;
export const setMuted = (m: boolean) => {
  muted = m;
  try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* storage blocked: mute lasts for this session only */ }
  if (m) haltBgm(0.15);
  else if (bgmWanted) startBgm();
  for (const l of listeners) l();
};
export const subscribeMute = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Global button tap sound: every enabled <button> gets the light wooden tap unless it says data-sfx="none" (or handles its own sound). */
export const bindButtonSfx = () => {
  const onClick = (ev: MouseEvent) => {
    const el = (ev.target as Element | null)?.closest?.('button');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const kind = el.getAttribute('data-sfx');
    if (kind === 'none') return;
    play(kind === 'stamp' ? 'stamp' : 'tap');
  };
  document.addEventListener('click', onClick);
  return () => document.removeEventListener('click', onClick);
};


const haltBgm = (fade: number) => {
  if (!ctx || !bgmGain || !bgmSrc) return;
  const now = ctx.currentTime;
  const src = bgmSrc;
  const g = bgmGain;
  try {
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(Math.max(0, g.gain.value), now);
    g.gain.linearRampToValueAtTime(0, now + Math.max(0.02, fade));
  } catch { /* closed context */ }
  bgmSrc = null;
  bgmGain = null;
  if (bgmStopping) clearTimeout(bgmStopping);
  bgmStopping = setTimeout(() => {
    try { src.stop(); } catch { /* already stopped */ }
    try { g.disconnect(); } catch { /* */ }
    bgmStopping = null;
  }, fade * 1000 + 40);
  bgmLog('stop');
};

/** Start (or keep) the reveal BGM looping. No-op if muted or if the AudioContext has not been unlocked yet. */
export const startBgm = () => {
  bgmWanted = true;
  if (muted || !ctx || !master) return;
  if (!running()) { void ctx.resume().then(() => { if (bgmWanted && running() && !muted) startBgm(); }).catch(() => undefined); return; }
  if (!bgmBuf) { decodeBgm(); return; }
  if (bgmSrc) return; // already playing
  if (bgmStopping) { clearTimeout(bgmStopping); bgmStopping = null; }
  const g = ctx.createGain();
  g.gain.value = 0;
  g.connect(master);
  const src = ctx.createBufferSource();
  src.buffer = bgmBuf;
  src.loop = true;
  src.connect(g);
  src.start();
  const t = ctx.currentTime;
  g.gain.linearRampToValueAtTime(BGM_GAIN, t + BGM_FADE_IN);
  bgmGain = g;
  bgmSrc = src;
  bgmLog('start');
};

/** Fade the reveal BGM out (default 1 s) and drop the loop once the fade ends. */
export const stopBgm = (fade = BGM_FADE_OUT) => {
  bgmWanted = false;
  haltBgm(fade);
};

/** Briefly dip the BGM under a loud sting (stamp / whistle), then restore. */
export const duckBgm = (seconds = 0.5, depth = 0.22) => {
  if (!ctx || !bgmGain || muted) return;
  const now = ctx.currentTime;
  const cur = Math.max(BGM_GAIN * 0.05, bgmGain.gain.value);
  try {
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setValueAtTime(cur, now);
    bgmGain.gain.linearRampToValueAtTime(BGM_GAIN * depth, now + 0.06);
    bgmGain.gain.linearRampToValueAtTime(BGM_GAIN, now + seconds);
  } catch { /* */ }
  bgmLog('duck');
};
