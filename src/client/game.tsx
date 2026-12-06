import './fonts.css';
import './index.css';

import { StrictMode, type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { StateResponse, Ballot, ClosedRound, RecountReport } from '../shared/api';
import type { Candidate, Election } from '../shared/engine';
import { bestPoll, hashStr, MAX_CANDIDATES, MAX_OWN_NOMS, PLATFORM_SIZE, randomName, randomParty, rng, YOU } from '../shared/engine';
import type { Nomination } from '../shared/engine';
import type { BallotCount, InvalidBallot } from '../shared/engine';
import { cleanName, MAX_NAME_LEN, nameProblem } from '../shared/names';
import { MAX_CUSTOM_POLICIES, MAX_POLICY_LEN } from '../shared/content';
import {
  ACTIVE_SPECIES, DISTRICTS, POLICY_BY_ID, SPECIES_BY_ID, TIERS, TIER_BY_ID,
  BALLOT_NOTES_FORGED, BALLOT_NOTES_VALID, INVALID_NOTE_DQ, INVALID_NOTES_FORGED, INVALID_NOTES_GENERIC, candidateName, partyName, recordSuffix,
} from '../shared/content';
import type { L10n, Lang, NameRef, PartyRef } from '../shared/content';
import { applyDocLang, detectLang, t } from './i18n';
import type { Key } from './i18n';
import { Art, ArtBg, Portrait, QueueSprite, SpeciesDot } from './Portrait';
import { bindArtGuards } from './guardArt';
import { localFetch } from './localApi';
import { clearAvatar, MAX_AVATAR_BYTES, saveAvatar, useAvatar } from './avatar';
import { bindButtonSfx, initSfx, isMuted, play, setMuted, startBgm, stopBgm, subscribeMute } from './sfx';

const IS_MOCK = import.meta.env.MODE === 'mock';
const api = async <T,>(path: string, body?: unknown): Promise<T> => {
  const res = await localFetch(path, { method: body === undefined ? 'GET' : 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = (await res.json()) as T & { status?: string; message?: string };
  if (!res.ok) throw new Error(data.message ?? `HTTP ${res.status}`);
  return data;
};

const q = (text: string, lang: Lang) => (lang === 'zh' ? `「${text}」` : `“${text}”`);

type Tab = 'ballot' | 'hall' | 'me';

const AppShell = ({ children, center }: { children: ReactNode; center?: boolean }) => (
  <>
    <ArtBg file="bg_main.png" alt="" className="page-bg" fallback={null} />
    <div className={'screen' + (center ? ' center' : '')}>{children}</div>
  </>
);

const App = () => {
  const [lang, setLangState] = useState<Lang>(detectLang());
  applyDocLang(lang); // sync, before paint: <html lang> follows the EN/中文 toggle
  const [s, setS] = useState<StateResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => {
    if (!IS_MOCK) return 'ballot';
    const tabQ = new URLSearchParams(location.search).get('tab');
    return tabQ === 'hall' || tabQ === 'me' ? tabQ : 'ballot';
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const mockSel = IS_MOCK ? new URLSearchParams(location.search).get('sel') : null;
  const [platform, setPlatform] = useState<string[]>([]);
  const [editing, setEditing] = useState<null | { kind: 'party' } | { kind: 'nick'; cand: Candidate }>(null);
  const [justVoted, setJustVoted] = useState(false);
  const [reveal, setReveal] = useState<string | null>(null);
  const [report, setReport] = useState<RecountReport | null>(null);
  const [helpOpen, setHelpOpen] = useState(() => IS_MOCK && new URLSearchParams(location.search).has('help'));
  useEffect(() => bindArtGuards(), []);
  useEffect(() => { initSfx(); return bindButtonSfx(); }, []); // t96u: sound effects (preloaded; start only after a gesture)
  const muted = useSyncExternalStore(subscribeMute, isMuted);
  // t90u: first-play 3-step modal (once; localStorage + Redis; re-openable from the voter's guide)
  const [hintOpen, setHintOpen] = useState(false);
  useEffect(() => {
    if (!s) return;
    const forced = IS_MOCK && new URLSearchParams(location.search).get('onboard');
    if (forced === '0') return;
    const already = !!(s.user.onboarded || seenOnboarded(s.username));
    if (forced !== '1' && (s.ballot || s.previous || s.closed) && !already) dismissOnboarding(s.username);
    if (forced !== '1' && (already || s.ballot || s.previous || s.closed)) return;
    const id = setTimeout(() => setHintOpen(true), 0);
    return () => clearTimeout(id);
  }, [s?.username, !!s?.ballot, s?.user.onboarded]);
  // the round being shown as "finished": the one I just voted in (rounds close when I vote), else my previous one
  const done: ClosedRound | null = s ? (s.closed ?? s.previous) : null;
  // auto-play the counting scene once, right after I vote (my vote closes my round)
  useEffect(() => {
    const p = s?.closed ?? (IS_MOCK ? s?.previous : null);
    const qs = new URLSearchParams(location.search);
    const force = IS_MOCK && qs.has('reveal'); // mock-only, for screenshots
    if (!p || (!force && (!p.myBallot || !p.result.totalVotes))) return;
    const key = 'seen:' + p.election.round;
    if (!force && (localStorage.getItem(key) || qs.has('noreveal'))) return;
    localStorage.setItem(key, '1');
    const id = setTimeout(() => setReveal(p.election.round), 0);
    return () => clearTimeout(id);
  }, [s?.closed, s?.previous]);
  // mock-only: open my recount report from the URL (?show=recount) for screenshots
  useEffect(() => {
    if (!IS_MOCK || !done?.myRecount || new URLSearchParams(location.search).get('show') !== 'recount') return;
    const id = setTimeout(() => setReport(done.myRecount), 0);
    return () => clearTimeout(id);
  }, [done]);

  const load = useCallback(async () => {
    try {
      setS(await api<StateResponse>('/state'));
      setErr(null);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  }, []);
  useEffect(() => {
    const id = setTimeout(() => void load(), 0);
    return () => clearTimeout(id);
  }, [load]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem('lang', l);
    void api('/lang', { lang: l }).catch(() => {});
  };
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setToast(msg.startsWith('POL:') ? t(lang, ('pol_' + msg.slice(4)) as 'pol_empty') : msg.startsWith('NAME:') ? t(lang, 'nameErr', { why: t(lang, ('why_' + msg.slice(5)) as 'why_empty') }) : msg.startsWith('NOM:') ? t(lang, ('nom_' + msg.slice(4)) as 'nom_own') : msg === 'ROUND:open' ? t(lang, 'nom_open') : msg);
    }
  };

  if (err) return <AppShell center><p className="muted">{err}</p><button className="btn" onClick={() => void load()}>↻</button></AppShell>;
  if (!s) return <AppShell center><div className="spinner" /></AppShell>;

  const e = s.election;
  const d = DISTRICTS[e.district]!;
  const L = (x: L10n) => x[lang];
  const nameOf = (c: Candidate) => candidateName(s.user.nicknames[c.pid] ?? c.name, lang);
  const recordOf = (c: Candidate) => Math.max(c.record, s.records[c.pid] ?? 0);

  const nextRound = () =>
    void run(async () => {
      await api('/next', {});
      setChosen(null);
      setPlatform([]);
      setJustVoted(false);
      setReport(null);
      window.scrollTo({ top: 0 });
    });

  const togglePolicy = (pid: string) => {
    play('flip');
    setPlatform((cur) => (cur.includes(pid) ? cur.filter((x) => x !== pid) : cur.length >= PLATFORM_SIZE ? [cur[1]!, pid] : [...cur, pid]));
  };

  return (
    <AppShell>
      {reveal && done && done.election.round === reveal && (
        <RevealScene cr={done} lang={lang} nameOf={nameOf} onDone={() => { setReveal(null); window.scrollTo({ top: 0 }); }} />
      )}
      <header className="top">
        <div>
          <h1 className="logo">{t(lang, 'title')}</h1>
          <div className="sub">{t(lang, 'round', { n: e.number })} · {L(d)}</div>
        </div>
        <div className="top-actions">
          <button className="help-btn" onClick={() => setHelpOpen(true)} aria-label={t(lang, 'help')}>{t(lang, 'help')}</button>
          <div className="top-row">
            <button
              type="button"
              className="help-btn sfx-btn"
              data-sfx="none"
              aria-pressed={muted}
              aria-label={t(lang, muted ? 'soundOff' : 'soundOn')}
              title={t(lang, muted ? 'soundOff' : 'soundOn')}
              onClick={() => { setMuted(!muted); if (muted) play('tap'); }}
            >{muted ? '🔇' : '🔊'}</button>
            <div className="langs">
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
              <button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>中文</button>
            </div>
          </div>
        </div>
      </header>

      <nav className="tabs">
        {(['ballot', 'hall', 'me'] as Tab[]).map((k) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {t(lang, k === 'ballot' ? 'tabBallot' : k === 'hall' ? 'tabHall' : 'tabMe')}
          </button>
        ))}
      </nav>

      {tab === 'ballot' && (
        <main>
          {done && (
            <Previous
              cr={done}
              lang={lang}
              nameOf={nameOf}
              onReplay={() => setReveal(done.election.round)}
              onRecount={() => void run(async () => setReport(await api<RecountReport>('/recount', {})))}
              onShowReport={() => setReport(done.myRecount)}
              onNext={s.closed ? nextRound : undefined}
            />
          )}
          <FoodChain lang={lang} />
          {e.law && (
            <div className="law">
              ⚖️ <b>{t(lang, 'law')}:</b> {POLICY_BY_ID[e.law.policy]?.text[lang]} <span className="muted">— <LongName text={showName(candidateName(e.law.winnerName, lang), lang)} /></span>
            </div>
          )}
          <District e={e} lang={lang} highlight={platform} />

          <div className="cands">
            {e.candidates.slice(0, MAX_CANDIDATES).map((c) => (
              <CandidateCard
                key={c.id}
                c={c}
                e={e}
                lang={lang}
                name={nameOf(c)}
                selected={s.ballot ? s.ballot.candidate === c.id : chosen === c.id || (IS_MOCK && mockSel === c.species)}
                voted={!!s.ballot}
                myPolicies={s.ballot?.candidate === c.id ? s.ballot.policies : chosen === c.id ? platform : []}
                share={s.closed ? s.closed.result.candidates.find((r) => r.id === c.id)?.support : undefined}
                me={s.username}
                record={recordOf(c)}
                onSelect={() => {
                  if (s.ballot) return;
                  if (chosen !== c.id) { play('select'); setPlatform([]); }
                  setChosen(c.id);
                }}
                onPolicy={togglePolicy}
                onRename={() => setEditing({ kind: 'nick', cand: c })}
              />
            ))}
          </div>

          {s.ballot ? (
            <>
              <ResultCard s={s} lang={lang} ballot={s.ballot} animate={justVoted} nameOf={nameOf} onToast={setToast} />
              {s.closed && (
                <div className="nextbar">
                  <button className="btn big" onClick={nextRound}>▶ {t(lang, 'nextRound')}</button>
                </div>
              )}
            </>
          ) : (
            <div className="votebar">
              <button
                className="btn big"
                data-sfx="stamp"
                disabled={!chosen || platform.length !== PLATFORM_SIZE}
                onClick={() =>
                  void run(async () => {
                    await api<Ballot>('/vote', { candidate: chosen, policies: platform });
                    setJustVoted(true);
                  })
                }
              >
                🗳️ {chosen && platform.length < PLATFORM_SIZE ? t(lang, 'pickN', { n: PLATFORM_SIZE - platform.length }) : t(lang, 'stamp')}
              </button>
            </div>
          )}

          <Nominations s={s} lang={lang} run={run} />

          <div className="party-row">
            <span className="muted">{t(lang, 'yourParty')}:</span> <PartyBadge p={s.user.party} lang={lang} />
            <button className="link" onClick={() => setEditing({ kind: 'party' })}>✎ {t(lang, 'rename')}</button>
          </div>
        </main>
      )}

      {tab === 'hall' && <Hall s={s} lang={lang} />}
      {tab === 'me' && <MyCorner s={s} lang={lang} run={run} setToast={setToast} />}

      {editing?.kind === 'party' && (
        <PartyEditor
          lang={lang}
          initial={s.user.party}
          onClose={() => setEditing(null)}
          onSave={(p) => void run(async () => { await api('/party', p); setEditing(null); })}
        />
      )}
      {editing?.kind === 'nick' && (
        <NameEditor
          lang={lang}
          title={t(lang, 'nickname')}
          initial={s.user.nicknames[editing.cand.pid] ?? editing.cand.name}
          onClose={() => setEditing(null)}
          onReset={() => void run(async () => { await api('/nickname', { candidate: editing.cand.id, name: null }); setEditing(null); })}
          onSave={(n) => void run(async () => { await api('/nickname', { candidate: editing.cand.id, name: n }); setEditing(null); })}
        />
      )}
      {report && done && <RecountModal report={report} pe={done.election} lang={lang} nameOf={nameOf} onClose={() => setReport(null)} />}
      {helpOpen && <HelpSheet lang={lang} onClose={() => setHelpOpen(false)} onReplay={() => { setHelpOpen(false); setTab('ballot'); setHintOpen(true); }} />}
      {hintOpen && (
        <Onboarding lang={lang} onClose={() => { dismissOnboarding(s.username); setHintOpen(false); }} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
};

const hueOf = (p: PartyRef) => {
  if (!('custom' in p)) return (p.adj * 47 + p.thing * 23 + p.org * 11) % 360;
  let h = 0;
  for (const ch of p.custom) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
};
/** Long free-text names: clamp (2 lines / 1 line for badges) with ellipsis; tap to show the full name. */
const LongName = ({ text, className = '' }: { text: string; className?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className={'ln ' + className + (open ? ' open' : '')} title={text}
      onClick={(ev) => { if (ev.currentTarget.scrollHeight > ev.currentTarget.clientHeight + 1 || ev.currentTarget.scrollWidth > ev.currentTarget.clientWidth + 1 || open) { ev.stopPropagation(); setOpen(!open); } }}>
      {text}
    </span>
  );
};
const namePhrase = (lang: Lang, key: Key, name: string, vars: Record<string, string | number> = {}) => {
  const [pre, post] = t(lang, key, { ...vars, name: '\u0001' }).split('\u0001');
  return <>{pre}<LongName text={name} />{post ?? ''}</>;
};

const PartyBadge = ({ p, lang }: { p: PartyRef; lang: Lang }) => {
  const tone = Math.floor(hueOf(p) / 60) % 6; // six calm paper tones (see .ptone-N in index.css), not a hue wheel
  return <span className={'party tag ptone-' + tone}><LongName text={showParty(p, lang)} /></span>;
};

/** Mock-only: force 40-char names and 20-char parties so wrap (not ellipsis) can be screenshot at 375px. */
const mockLongNames = () => IS_MOCK && new URLSearchParams(location.search).has('longnames');
const LONG_CAND = { zh: '兄控調英茶昆華麗參選人名字測試用字填滿四十字整壹貳參肆伍陸柒捌玖拾壹貳參肆伍陸柒', en: 'BrotherControlTeaKunSuperLongCandidateXX' };
const LONG_PARTY = { zh: '燈炎愛國聯盟二十整字名額一二三四五六七八', en: 'LampFlamePatriotPACX' };
// mock-only (?fontnames=1): names with chars outside the base font subset, to exercise the unicode-range chunks (t77u)
const mockFontNames = () => IS_MOCK && new URLSearchParams(location.search).has('fontnames');
const FONT_TEST = ['兄控調英', '燈炎愛', '茶昆 七伍八十', 'ㄅㄆㄇ ㄉㄊㄋㄌ', '１２３　ＡＢＣ‧', '兄控調英燈炎愛茶昆七伍八十ㄅㄆㄇ１２３　‧'];
const fontTestPick = (seed: string, shift = 0) => FONT_TEST[([...seed].reduce((a, c, i) => a + c.charCodeAt(0) * (i + 7), shift)) % FONT_TEST.length]!;
const showName = (name: string, lang: Lang) => (mockFontNames() ? fontTestPick(name) : mockLongNames() ? LONG_CAND[lang] : name);
const showParty = (p: PartyRef, lang: Lang) => (mockFontNames() ? fontTestPick(partyName(p, lang), 3) : mockLongNames() ? LONG_PARTY[lang] : partyName(p, lang));

/** t76u: portrait | full wrapping name / party+meta | 44px actions. No ellipsis. */
const NomIdentity = ({ species, name, party, meta, mine }: { species: string; name: string; party?: string; meta: string; mine?: boolean }) => {
  const myAvatar = useAvatar();
  return (
  <span className="nom-who">
    <SpeciesDot species={species} size={20} avatar={mine ? myAvatar : null} />
    <span className="nom-text">
      <span className="nom-name">{name}</span>
      {(party || meta) ? <span className="nom-meta muted small">{party ? <><LongName text={party} />{meta ? ' · ' : ''}</> : null}{meta}</span> : null}
    </span>
  </span>
  );
};
const District = ({ e, lang, highlight }: { e: Election; lang: Lang; highlight: string[] }) => (
  <section className="card district">
    <div className="card-title">🏘️ {t(lang, 'voters')} · {DISTRICTS[e.district]![lang]}</div>
    {e.electorate.map((v) => {
      const sp = SPECIES_BY_ID[v.species]!;
      const eff = highlight.reduce((a, pid) => a + (POLICY_BY_ID[pid]?.effects[v.species] ?? 0), 0);
      return (
        <div className="bar-row" key={v.species}>
          <span className="bar-label"><SpeciesDot species={sp.id} size={18} /> {sp.name[lang]}</span>
          <span className="bar"><span style={{ width: `${v.weight}%`, background: sp.color }} /></span>
          <span className="bar-num">{v.weight}%</span>
          <span className={'eff ' + (eff > 0 ? 'up' : eff < 0 ? 'down' : '')}>{highlight.length ? (eff > 0 ? '😊' : eff < 0 ? '😠' : '😐') : ''}</span>
        </div>
      );
    })}
  </section>
);

const EffectChips = ({ pid, e, lang }: { pid: string; e: Election; lang: Lang }) => {
  const pol = POLICY_BY_ID[pid];
  if (!pol) return null;
  const voters = new Set(e.electorate.map((v) => v.species));
  return (
    <span className="chips">
      {Object.entries(pol.effects)
        .filter(([sid]) => voters.has(sid))
        .map(([sid, v]) => (
          <span key={sid} className={'chip tag ' + (v > 0 ? 'up' : 'down')} title={SPECIES_BY_ID[sid]!.name[lang]}>
            <SpeciesDot species={sid} size={14} />{SPECIES_BY_ID[sid]!.name[lang]}{v > 0 ? '▲' : '▼'}
          </span>
        ))}
    </span>
  );
};

const CandidateCard = (props: {
  c: Candidate; e: Election; lang: Lang; name: string; selected: boolean; voted: boolean; myPolicies: string[];
  share: number | undefined; record: number; me: string; onSelect: () => void; onPolicy: (pid: string) => void; onRename: () => void;
}) => {
  const { c, e, lang, selected, voted, record } = props;
  const myAvatar = useAvatar();
  const suffix = recordSuffix(record);
  const sp = SPECIES_BY_ID[c.species]!;
  return (
    <article className={'cand' + (selected ? ' sel' : '') + (voted && !selected ? ' dim' : '') + (c.disqualified ? ' dq' : '')} onClick={c.disqualified ? undefined : props.onSelect}>
      <div className="cand-head">
        <Portrait species={c.species} mood={c.disqualified ? 'arrested' : selected && voted ? 'happy' : 'neutral'} avatar={c.nominatedBy === props.me ? myAvatar : null} />
        <div className="cand-id">
          <div className="cand-name">
            <LongName text={showName(props.name, lang)} />
            <button className="link small" onClick={(ev) => { ev.stopPropagation(); props.onRename(); }} aria-label="rename">✎</button>
          </div>
          <div className="muted small cand-traits">{sp.name[lang]} <TierBadge tier={sp.tier} lang={lang} /></div>
          <PartyBadge p={c.party} lang={lang} />
          {c.nominatedBy && <div className="nominee small">⭐ {c.nominatedBy === props.me ? t(lang, 'yourNominee') : t(lang, 'nominatedBy', { u: c.nominatedBy })}</div>}
          {record > 0 && <span className="record">🚔 {t(lang, 'record', { n: record })}</span>}
          {c.disqualified && <span className="arrested-tag">⛓️ {t(lang, 'arrestedNow')}</span>}
        </div>
        {props.share !== undefined && <div className="share">{Math.round(props.share * 100)}%</div>}
      </div>
      <div className="policy-quote">
        {selected && <div className="trait effect-label" title={t(lang, 'traitPolicyNote')}>⚖️ {t(lang, 'traitPolicy')}</div>}
        {selected && (
          <ul className="policies">
            {c.policies.map((pid) => {
              const on = props.myPolicies.includes(pid);
              return (
                <li key={pid}>
                  <button
                    className={'policy' + (on ? ' on' : '')}
                    data-sfx="none"
                    disabled={voted}
                    onClick={(ev) => { ev.stopPropagation(); props.onPolicy(pid); }}
                  >
                    <span className="policy-body">
                      <span className="check">{on ? '✔' : ''}</span>
                      <span className="ptext">{q(POLICY_BY_ID[pid]!.text[lang], lang)}{suffix && <em className="suffix"> {suffix[lang]}</em>}</span>
                      <EffectChips pid={pid} e={e} lang={lang} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {!selected && (
          <div className="teaser muted small">{q(POLICY_BY_ID[c.policies[0]!]!.text[lang], lang)} …</div>
        )}
      </div>
    </article>
  );
};

const useCountUp = (target: number, on: boolean) => {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!on) return;
    let n = 0;
    const id = setInterval(() => {
      n += Math.max(1, Math.round(target / 25));
      if (n >= target) { n = target; clearInterval(id); }
      setV(n);
    }, 30);
    return () => clearInterval(id);
  }, [target, on]);
  return on ? v : target;
};

const ResultCard = ({ s, lang, ballot, animate, nameOf, onToast }: {
  s: StateResponse; lang: Lang; ballot: Ballot; animate: boolean; nameOf: (c: Candidate) => string; onToast: (m: string) => void;
}) => {
  const e = s.election;
  const poll = useCountUp(ballot.poll, animate);
  const best = useMemo(() => bestPoll(e), [e]);
  const c = e.candidates.find((x) => x.id === ballot.candidate)!;
  const shareText = t(lang, 'shareText', { day: e.number, name: nameOf(c), species: SPECIES_BY_ID[c.species]!.name[lang], poll: ballot.poll, streak: s.user.streak });
  return (
    <section className={'card result' + (animate ? ' stamped' : '')}>
      <div className="stamp-mark">✔</div>
      <div className="muted">{t(lang, 'polled')}</div>
      <div className="poll">{poll}<small>/100</small></div>
      <div className="muted small">{t(lang, 'inDistrict', { d: DISTRICTS[e.district]![lang] })} · {t(lang, 'best', { n: best.poll })}</div>
      <div className="stats">
        <div><b>🔥 {s.user.streak}</b><span>{t(lang, 'streak')}</span></div>
        <div><b>👑 {s.user.kingmaker}</b><span>{t(lang, 'kingmaker')}</span></div>
        <div><b>{s.user.points}</b><span>{t(lang, 'points')}</span></div>
      </div>
      {s.closed && <div className="muted small">{t(lang, 'counted', { n: s.closed.result.totalVotes })}</div>}
      <button
        className="btn"
        onClick={() => {
          void navigator.clipboard?.writeText(shareText).catch(() => {});
          onToast(t(lang, 'copied'));
        }}
      >
        💬 {t(lang, 'share')}
      </button>
      <div className="sharetext small">{shareText}</div>
    </section>
  );
};

/** Result banner for my finished round. Right after voting it carries the big "Next round" button —
 *  rounds never end on a timer, only when I move on. */
const Previous = ({ cr, lang, nameOf, onReplay, onRecount, onShowReport, onNext }: {
  cr: ClosedRound; lang: Lang; nameOf: (c: Candidate) => string; onReplay: () => void; onRecount: () => void; onShowReport: () => void; onNext?: (() => void) | undefined;
}) => {
  const { election: pe, result, myRecount } = cr;
  if (!result.totalVotes) return <div className="banner muted">🪑 {t(lang, 'noVotesPrev')}</div>;
  const w = pe.candidates.find((c) => c.id === result.winner)!;
  const row = result.candidates.find((c) => c.id === w.id)!;
  const sp = SPECIES_BY_ID[w.species]!;
  const byId = (id: string) => pe.candidates.find((c) => c.id === id)!;
  return (
    <section className="banner elected">
      <div className="banner-row">
        <div className="winner-stand">
          <Portrait species={w.species} mood="happy" small />
          <Art file="podium.png" alt="" className="podium-img" fallback={null} />
        </div>
        <div>
          <div className="small caps">🎉 {t(lang, 'elected', { n: pe.number })} · {DISTRICTS[pe.district]![lang]}</div>
          <b><LongName text={showName(nameOf(w), lang)} /></b> <span className="muted small">({sp.name[lang]} <TierBadge tier={sp.tier} lang={lang} />, {t(lang, 'supportPct', { n: Math.round(row.support * 100) })}{row.underdog ? ` · ${t(lang, 'underdog', { n: Math.round(row.underdog * 100) })}` : ''})</span>
          <div className="small">{q(POLICY_BY_ID[row.topPolicies[0]!]!.text[lang], lang)} {t(lang, 'nowLaw')}</div>
        </div>
      </div>
      {result.overturnedFrom && <div className="alert">🔁 {t(lang, 'overturned', { name: nameOf(w) })}</div>}
      {result.arrests.map((a) => (
        <div className="alert" key={a.pid + a.how}>
          {a.how === 'audit' ? t(lang, 'auditFound', { name: nameOf(byId(a.cid)), n: a.fake }) : t(lang, 'fraudFound', { name: nameOf(byId(a.cid)), n: a.fake })}
          {a.by ? ` (u/${a.by})` : ''} <span className="muted small">{t(lang, 'banned')}</span>
        </div>
      ))}
      <div className="row left">
        <button className="btn tiny ghost" onClick={onReplay}>🎬 {t(lang, 'replay')}</button>
        {myRecount ? (
          <button className="btn tiny ghost" onClick={onShowReport}>🔍 {t(lang, 'recountUsed')}</button>
        ) : (
          <button className="btn tiny" onClick={onRecount}>🔍 {t(lang, 'recount')}</button>
        )}
      </div>
      <div className="secret small muted">🗳️ {t(lang, 'secretBallot')}</div>
      {onNext && <button className="btn big next" onClick={onNext}>▶ {t(lang, 'nextRound')}</button>}
    </section>
  );
};

/** 開票動畫: every voter species lines up and drops a ballot, then the bars fill and the winner is stamped. */
type Phase = 'queue' | 'announce' | 'unseal' | 'count' | 'empty' | 'reconcile';
const PHASES: Phase[] = ['queue', 'announce', 'unseal', 'count', 'empty', 'reconcile'];
const CALL_ONE_BY_ONE = 15; // ballots called individually, the rest are batch-counted
const CALL_MS = 750;
const BATCH_MS = 5000;
type CallBallot = { cid: string; invalid?: InvalidBallot; mine?: boolean };
const invalidNote = (b: InvalidBallot, lang: Lang) => {
  if (b.reason === 'forged') return INVALID_NOTES_FORGED[b.note % INVALID_NOTES_FORGED.length]![lang];
  if (b.reason === 'disqualified') return INVALID_NOTE_DQ[lang];
  return INVALID_NOTES_GENERIC[b.note % INVALID_NOTES_GENERIC.length]![lang];
};
/** 正-style tally marks (each 正 = 5), capped so big numbers stay tidy. */
const Marks = ({ n }: { n: number }) => {
  const full = Math.min(Math.floor(n / 5), 6);
  const rest = n - full * 5;
  return <span className="marks">{'正'.repeat(full)}{n <= 30 ? ['', '一', '丅', '下', '止'][rest] ?? '' : '…'}</span>;
};

/** Results reveal = queue animation, then the 5-step counting ceremony (唱票). ≤ ~35 s, skippable, no countdown. */
const RevealScene = ({ cr, lang, nameOf, onDone }: { cr: ClosedRound; lang: Lang; nameOf: (c: Candidate) => string; onDone: () => void }) => {
  const myAvatar = useAvatar();
  const { election: pe, result } = cr;
  const params = new URLSearchParams(location.search);
  const forced = IS_MOCK ? (params.get('stage') as Phase | null) : null; // mock-only, for screenshots
  const [phase, setPhase] = useState<Phase>(forced && PHASES.includes(forced) ? forced : 'queue');
  const count: BallotCount = result.count ?? { issued: result.totalVotes, inBox: result.totalVotes, valid: result.totalVotes, invalid: 0, unreturned: 0, invalidBallots: [] };
  // the order ballots come out of the box (seeded, so replays look the same)
  const ballots = useMemo<CallBallot[]>(() => {
    const list: CallBallot[] = [];
    for (const r of result.candidates) for (let i = 0; i < r.votes; i++) list.push({ cid: r.id });
    for (const b of count.invalidBallots) list.push({ cid: b.cid, invalid: b });
    const r = rng(hashStr('call:' + pe.round));
    for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [list[i], list[k]] = [list[k]!, list[i]!]; }
    // ⭐ 你的一票: highlight my ballot to me only (secret ballot — nobody else's identity is shown)
    const mineCid = cr.myBallot?.candidate;
    if (mineCid) {
      const dq = pe.candidates.find((c) => c.id === mineCid)?.disqualified || result.arrests.some((a) => a.cid === mineCid);
      const mine = list.findIndex((x) => x.cid === mineCid && !x.mine && (!!x.invalid === dq));
      if (mine >= 0) {
        list[mine] = { ...list[mine]!, mine: true };
        const slot = Math.min(mine, Math.floor(r() * Math.min(CALL_ONE_BY_ONE, list.length)));
        if (mine !== slot) [list[mine], list[slot]] = [list[slot]!, list[mine]!];
      }
    }
    return list;
  }, [result, count.invalidBallots, pe.round, cr.myBallot, pe.candidates]);
  const solo = Math.min(CALL_ONE_BY_ONE, ballots.length);
  const [called, setCalled] = useState(forced === 'count' ? (params.has('mine') ? ballots.findIndex((b) => b.mine) + 1 : Math.min(6, ballots.length)) : forced && PHASES.indexOf(forced) > 3 ? ballots.length : 0);
  // queue walkers: all 18 species turn out (turnout isn't a vote choice); I walk in the line too
  const walkers = useMemo(() => {
    const list = ACTIVE_SPECIES.map((x) => x.id);
    const r = rng(hashStr('line:' + pe.round));
    for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [list[i], list[k]] = [list[k]!, list[i]!]; }
    list.splice(Math.min(3, list.length), 0, YOU);
    return list;
  }, [pe.round]);
  // slower march (user t58u): each walker takes WALK_MS to cross, 450 ms apart, so the drawings can be seen. Queue ~11.8 s total.
  const WALK_GAP = 450;
  const WALK_MS = 2800;
  const QUEUE_MS = WALK_GAP * walkers.length + WALK_MS + 400;
  // mock-only: ?qms=N pauses the queue at N ms so screenshots can freeze a frame
  const qmsRaw = IS_MOCK && params.has('qms') ? Number(params.get('qms')) : NaN;
  const qFreeze = Number.isFinite(qmsRaw);
  const walkerStyle = (i: number): CSSProperties => qFreeze
    ? { animationDuration: `${WALK_MS}ms, .3s`, animationDelay: `${i * WALK_GAP - qmsRaw}ms, 0ms`, animationPlayState: 'paused', animationFillMode: 'both' }
    : { animationDuration: `${WALK_MS}ms, .3s`, animationDelay: `${i * WALK_GAP}ms, 0ms` };


  // phase timeline (no visible timer)
  useEffect(() => {
    if (forced) return;
    const next: Partial<Record<Phase, [Phase, number]>> = { queue: ['announce', QUEUE_MS], announce: ['unseal', 3200], unseal: ['count', 3400], empty: ['reconcile', 2800] };
    const step = next[phase];
    if (!step) return;
    const id = setTimeout(() => setPhase(step[0]), step[1]);
    return () => clearTimeout(id);
  }, [phase, forced, QUEUE_MS]);
  // calling ballots: one by one, then batch the rest
  useEffect(() => {
    if (forced || phase !== 'count') return;
    if (called >= ballots.length) {
      const id = setTimeout(() => setPhase('empty'), 1400);
      return () => clearTimeout(id);
    }
    const batch = called >= solo;
    const stepN = batch ? Math.max(1, Math.ceil((ballots.length - solo) / (BATCH_MS / 100))) : 1;
    const id = setTimeout(() => setCalled(Math.min(ballots.length, called + stepN)), batch ? 100 : CALL_MS);
    return () => clearTimeout(id);
  }, [phase, called, ballots.length, solo, forced]);

  const shown = ballots.slice(0, called);
  const tallyOf = (cid: string) => shown.filter((b) => b.cid === cid && !b.invalid).length;
  const invalidSoFar = shown.filter((b) => b.invalid).length;
  const current = phase === 'count' && called > 0 && called <= solo ? ballots[called - 1] : undefined;
  const byId = (id: string) => pe.candidates.find((c) => c.id === id)!;
  const w = byId(result.winner);
  const stepNo = PHASES.indexOf(phase); // 0 = queue
  const out = (cid: string) => byId(cid).disqualified || result.arrests.some((a) => a.cid === cid);
  const skip = () => { setCalled(ballots.length); setPhase('reconcile'); };
  // t100u: loop the count BGM from the queue walk-in; fade out over 1s after the winner stamp (so the stamp can duck first).
  useEffect(() => {
    startBgm();
    return () => stopBgm(0.4);
  }, []);
  // t99u sounds: a soft carpet footstep as each walker enters the booth; a paper rustle per called ballot
  // (the fast-count batch stays quiet); a big stamp when the winner is announced; a whistle for arrests.
  useEffect(() => {
    if (forced || qFreeze || phase !== 'queue') return;
    const ids: number[] = [];
    // each walker: two light steps as they start walking in (280 ms apart). Global throttle in play('step') keeps overlaps soft.
    walkers.forEach((_, i) => {
      const t0 = i * WALK_GAP;
      ids.push(window.setTimeout(() => play('step'), t0));
      ids.push(window.setTimeout(() => play('step'), t0 + 280));
    });
    return () => { for (const id of ids) clearTimeout(id); };
  }, [phase, forced, qFreeze, walkers]);
  useEffect(() => {
    if (phase !== 'count' || !current) return;
    if (current.invalid) play('paper', { rate: 0.75, gain: 0.7 }); // duller, quieter paper for a spoiled ballot
    else play('paper', { gain: current.mine ? 1.4 : 1 });
  }, [phase, called]); // eslint-disable-line react-hooks/exhaustive-deps
  const winnerSounded = useRef(false);
  useEffect(() => {
    if (phase !== 'reconcile' || winnerSounded.current) return;
    winnerSounded.current = true;
    if (count.valid > 0) play('stampBig');
    if (result.arrests.length > 0) setTimeout(() => play('whistle'), count.valid > 0 ? 550 : 0);
    const fade = setTimeout(() => stopBgm(1), count.valid > 0 ? 280 : 0);
    return () => clearTimeout(fade);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo({ top: 0 }); }, [phase]);
  // mock-only: expose scroll metrics so we can verify phones can scroll the PAGE, not a trapped box
  useEffect(() => {
    if (!IS_MOCK || !params.has('scrollcheck')) return;
    const bg = document.querySelector('.reveal-bg');
    const cs = bg ? getComputedStyle(bg) : null;
    const report = {
      doc: document.documentElement.scrollHeight,
      win: window.innerHeight,
      overflow: cs?.overflowY,
      position: cs?.position,
      touchAction: cs?.touchAction,
      bgScroll: bg ? { sh: (bg as HTMLElement).scrollHeight, ch: (bg as HTMLElement).clientHeight } : null,
      pageIsScroller: document.documentElement.scrollHeight > window.innerHeight + 8,
    };
    document.documentElement.dataset.scrollcheck = JSON.stringify(report);
  }, [phase, called]);

  return (
    <div className="reveal-bg">
      <div className="reveal">
        <div className="reveal-title">🗳️ {phase === 'queue' ? t(lang, 'queueing') : `${t(lang, 'stageN', { n: stepNo })} · ${t(lang, ('st' + stepNo) as 'st1')}`} · {t(lang, 'round', { n: pe.number })}</div>
        {phase !== 'queue' && (
          <ol className="steps">{[1, 2, 3, 4, 5].map((k) => <li key={k} className={k < stepNo ? 'done' : k === stepNo ? 'on' : ''}>{k}</li>)}</ol>
        )}
        <div className={'stage cer-' + phase}>
          <ArtBg file="bg_main.png" alt="" className="stage-bg" fallback={<div className="stage-bg fallback" />} />
          {(phase === 'count' || phase === 'empty' || phase === 'reconcile') && (
            <Art key={phase === 'reconcile' ? 'final' : 'blank'} file={phase === 'reconcile' ? 'tally_board.png' : 'tally_board_blank.png'} alt="" className="stage-board" fallback={null} />
          )}
          {phase === 'queue' && (
            <>
              <div className="ballot-box"><Art file="ballot_box.png" alt="ballot box" className="box-img" fallback={<span>🗳️</span>} /></div>
              {walkers.map((sp, i) => (
                <div key={i} className={'walker' + (sp === YOU ? ' me' : '')} style={walkerStyle(i)}>
                  {sp === YOU ? <><QueueSprite species={YOU} /><small className={'tag you-tag' + (myAvatar ? ' has-av' : '')}>{myAvatar && <img src={myAvatar} alt="" className="you-avatar" draggable={false} />}{t(lang, 'you')}</small></> : <QueueSprite species={sp} />}
                  <span className="paper" aria-hidden style={{ animationDelay: `${i * WALK_GAP + 2050}ms` }} />
                </div>
              ))}
              <div className="turnout small">
                {t(lang, 'turnout', { n: walkers.filter((x) => x !== YOU).length, b: count.issued })}
                <div className="crowd">{walkers.map((sp, i) => <span key={i} className={sp === YOU ? 'me' : ''} style={{ animationDelay: `${i * WALK_GAP + 2200}ms` }}><QueueSprite species={sp} /></span>)}</div>
              </div>
            </>
          )}
          {phase === 'announce' && (
            <div className="cer-center">
              <div className="megaphone">📣</div>
              <div className="cer-big">{t(lang, 'announce', { n: pe.number, issued: count.issued })}</div>
              <div className="small">{t(lang, 'announceSub')}</div>
            </div>
          )}
          {phase === 'unseal' && (
            <div className="cer-center">
              <div className="box-seal">
                <Art file="ballot_box_sealed.png" alt="sealed ballot box" className="box-img big" fallback={<span className="big-emoji">🗳️</span>} />
                <span className="seal">🔒</span>
                <span className="seal open">🔓</span>
                <span className="magnifier">🔍</span>
              </div>
              <div className="small strong">{t(lang, 'sealOk')}</div>
              <div className="small muted">{t(lang, 'unsealing')}</div>
            </div>
          )}
          {phase === 'count' && (
            <div className="cer-center">
              {current ? (
                <div key={called} className={'call-ballot' + (current.invalid ? ' invalid' : '') + (current.mine ? ' mine' : '')}>
                  <div className="small muted">{t(lang, 'ballotNo', { n: called })}</div>
                  {current.mine && <div className="voter">⭐ {t(lang, 'myVote')}</div>}
                  {current.invalid ? (
                    <>
                      <div className="cer-big">❌ {t(lang, 'callInvalid')}</div>
                      <div className="small">{invalidNote(current.invalid, lang)}</div>
                    </>
                  ) : (
                    <div className="cer-big">📄 {namePhrase(lang, 'callVote', nameOf(byId(current.cid)))}</div>
                  )}
                </div>
              ) : (
                <div className="cer-big">{called < ballots.length ? `⏩ ${t(lang, 'fastCount', { n: ballots.length - called })}` : '📋'}</div>
              )}
            </div>
          )}
          {phase === 'empty' && (
            <div className="cer-center">
              <div className="box-tilt"><Art file="ballot_box_open.png" alt="empty ballot box" className="box-img big" fallback={<span className="big-emoji">🗳️</span>} /></div>
              <div className="cer-big">{t(lang, 'emptyBox')}</div>
              <div className="small muted">🦋 {t(lang, 'emptyBoxSub')}</div>
            </div>
          )}
          {phase === 'reconcile' && (
            <div className="cer-center">
              <div className="recon">
                <div><span>{t(lang, 'issued')}</span><b>{count.issued}</b></div>
                <div><span>{t(lang, 'validN')}</span><b>{count.valid}</b></div>
                <div><span>{t(lang, 'invalidN')}</span><b>{count.invalid}</b></div>
                <div><span>{t(lang, 'unreturned')}</span><b>{count.unreturned}</b></div>
              </div>
            </div>
          )}
        </div>
        {(phase === 'count' || phase === 'empty' || phase === 'reconcile') && (
          <div className="tally">
            {result.candidates.map((r) => {
              const c = byId(r.id);
              const won = phase === 'reconcile' && r.id === w.id && count.valid > 0;
              const v = phase === 'reconcile' ? r.votes : tallyOf(r.id);
              return (
                <div key={r.id} className={'tally-row ceremony' + (won ? ' won' : '') + (out(r.id) ? ' dq' : '')}>
                  <span className="tally-who"><SpeciesDot species={c.species} size={16} /> <LongName text={nameOf(c)} /></span>
                  <Marks n={v} />
                  <span className="tally-score">
                    {won ? <span className="win-stamp"><Art file="stamp.png" alt="" className="stamp-img" fallback={null} /></span> : null}
                    <b className="num">{v}</b>
                  </span>
                </div>
              );
            })}
            <div className="tally-row ceremony invalid">
              <span>❌ {t(lang, 'invalidRow')}</span>
              <Marks n={phase === 'reconcile' ? count.invalid : invalidSoFar} />
              <b className="num">{phase === 'reconcile' ? count.invalid : invalidSoFar}</b>
            </div>
          </div>
        )}
        {phase === 'reconcile' && result.arrests.length > 0 && (
          <div className="arrests">
            {result.arrests.map((a) => (
              <div className="alert" key={a.cid}>
                {t(lang, a.how === 'audit' ? 'auditFound' : 'fraudFound', { name: nameOf(byId(a.cid)), n: a.fake })}
              </div>
            ))}
          </div>
        )}
        <button className="btn cer-go" onClick={phase === 'reconcile' ? onDone : skip}>{phase === 'reconcile' ? t(lang, 'close') : t(lang, 'skip')}</button>
      </div>
    </div>
  );
};

const RecountModal = ({ report, pe, lang, nameOf, onClose }: {
  report: RecountReport; pe: Election; lang: Lang; nameOf: (c: Candidate) => string; onClose: () => void;
}) => {
  const byId = (id: string) => pe.candidates.find((c) => c.id === id)!;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= report.sample.length) return;
    const id = setTimeout(() => setShown(shown + 1), 500);
    return () => clearTimeout(id);
  }, [shown, report.sample.length]);
  const done = shown >= report.sample.length;
  return (
    <Modal onClose={onClose}>
      <div className="card-title">🔍 {t(lang, 'recountTitle', { n: pe.number })}</div>
      <div className="muted small">{t(lang, 'recountChance', { k: report.recountNo, p: Math.round(report.chance * 100) })}</div>
      <ul className="ballots">
        {report.sample.slice(0, shown).map((b, i) => (
          <li key={i} className={'ballot' + (b.forged ? ' forged' : '')}>
            <b>{t(lang, 'ballotNo', { n: b.no })}</b> {t(lang, 'votedFor', { name: nameOf(byId(b.candidate)) })}
            <div className="small">{(b.forged ? BALLOT_NOTES_FORGED : BALLOT_NOTES_VALID)[b.note]![lang]}</div>
          </li>
        ))}
      </ul>
      {done && (
        <div className={'verdict' + (report.found ? ' bad' : '')}>
          {report.found ? (
            <>
              <div>{t(lang, 'fraudFound', { name: nameOf(byId(report.found.cid)), n: report.found.fake })}</div>
              <div className="small">⛓️ {t(lang, 'banned')}</div>
              {report.overturned && <div>🔁 {t(lang, 'overturned', { name: nameOf(byId(report.winner)) })}</div>}
            </>
          ) : (
            t(lang, 'noFraud')
          )}
        </div>
      )}
      <div className="row"><button className="btn" onClick={onClose}>{t(lang, 'close')}</button></div>
    </Modal>
  );
};

const TierBadge = ({ tier, lang }: { tier: string; lang: Lang }) => {
  const tr = TIER_BY_ID[tier]!;
  return <span className={'tier tier-' + tier}>{tr.icon} {tr.name[lang]}</span>;
};

const onbKey = (user: string) => 'onboarded:' + user;
const seenOnboarded = (user: string) => { try { return !!localStorage.getItem(onbKey(user)); } catch { return false; } };
const markOnboarded = (user: string) => { try { localStorage.setItem(onbKey(user), '1'); } catch { /* storage blocked: Redis / next visit may show it again */ } };
const dismissOnboarding = (user: string) => {
  markOnboarded(user);
  void api('/onboarded', {}).catch(() => { /* localStorage already recorded it; Redis is a backup */ });
};

/** t90u: compact 3-step first-play modal. All three steps at once; ✕ or the backdrop closes it. */
const Onboarding = ({ lang, onClose }: { lang: Lang; onClose: () => void }) => (
  <Modal onClose={onClose} className="onb-modal">
    <div className="onb" role="dialog" aria-labelledby="onb-title" aria-modal="true">
      <div className="onb-head">
        <span className="guide-no">No.001</span>
        <b className="note onb-title" id="onb-title">{t(lang, 'onbTitle')}</b>
        <button type="button" className="onb-x" onClick={onClose} aria-label={t(lang, 'onbGot')}>✕</button>
      </div>
      <hr className="guide-rule" />
      <ol className="onb-steps">
        {([1, 2, 3] as const).map((n) => (
          <li key={n}>
            <span className="tag onb-n">{n}</span>
            <span className="note">{t(lang, ('onb' + n) as Key)}</span>
          </li>
        ))}
      </ol>
    </div>
  </Modal>
);

const FoodChain = ({ lang }: { lang: Lang }) => (
  <div className="foodchain" title={t(lang, 'foodChain')}>
    <span className="fc-label">🍽️ {t(lang, 'foodChain')}</span>
    {TIERS.map((tr, i) => (
      <span key={tr.id} className="fc-step">
        {i > 0 && <i>›</i>}
        <span className={'tier tier-' + tr.id}>{tr.icon} {tr.name[lang]}</span>
      </span>
    ))}
  </div>
);

const Nominations = ({ s, lang, run }: { s: StateResponse; lang: Lang; run: (fn: () => Promise<unknown>) => Promise<void> }) => {
  const [species, setSpecies] = useState(ACTIVE_SPECIES[0]!.id);
  const [name, setName] = useState<NameRef>(() => randomName(Math.random));
  const [editId, setEditId] = useState<string | null>(null);
  const onBallot = s.election.candidates.filter((c) => c.nominatedBy === s.username);
  const mine = s.myNominations;
  const canAdd = mine.length < MAX_OWN_NOMS;
  const startEdit = (n: Nomination) => { setEditId(n.id!); setSpecies(n.species); setName(n.name); };
  const reset = () => { setEditId(null); setName(randomName(Math.random)); };
  useEffect(() => {
    if (!IS_MOCK) return;
    const q = new URLSearchParams(location.search);
    if (q.has('longnames') || q.has('fontnames') || q.has('noms')) {
      document.getElementById('nominate')?.scrollIntoView({ block: 'start' });
    }
  }, [s.myNominations.length, s.nominations.length]);
  return (
    <section className="card" id="nominate">
      <div className="card-title">⭐ {t(lang, 'nominateTitle')}</div>
      <p className="note roster-note">{t(lang, 'rosterShort', { k: MAX_OWN_NOMS })}</p>
      {s.rosterBlocked && <div className="alert">{t(lang, 'rosterBlocked')}</div>}
      {onBallot.map((c) => <div key={c.id} className="alert ok">⭐ {t(lang, 'myNomineeRunning', { name: candidateName(c.name, lang) })}</div>)}
      {mine.length > 0 && <div className="small caps">{t(lang, 'myNomsTitle', { n: mine.length, k: MAX_OWN_NOMS })}</div>}
      {mine.map((n) => {
        const running = onBallot.some((c) => c.pid === `nom:${n.id}`);
        const banned = s.rosterBanned.includes(n.id!);
        return (
          <div key={n.id} className={'nom me' + (editId === n.id ? ' editing' : '')}>
            <NomIdentity
              mine
              species={n.species}
              name={showName(candidateName(n.name, lang), lang)}
              party={showParty(n.party, lang)}
              meta={`${running ? t(lang, 'nomRunning') : banned ? t(lang, 'nomBanned') : t(lang, 'nomRoster')}`}
            />
            <div className="nom-actions">
              <button className="btn tiny ghost" aria-label={t(lang, 'rename')} onClick={() => startEdit(n)}>✎</button>
              <button className="btn tiny ghost" aria-label={t(lang, 'withdraw')} onClick={() => void run(async () => { await api('/nominate/remove', { id: n.id }); if (editId === n.id) reset(); })}>🗑</button>
            </div>
          </div>
        );
      })}
      {(canAdd || editId) && (
        <div className="form">
          {editId && <div className="small strong">✎ {t(lang, 'editNominee')}</div>}
          <label>{t(lang, 'species')}
            <select value={species} onChange={(ev) => setSpecies(ev.target.value)}>
              {ACTIVE_SPECIES.map((sp) => <option key={sp.id} value={sp.id}>{sp.name[lang]} · {TIER_BY_ID[sp.tier]!.name[lang]}</option>)}
            </select>
          </label>
          <NameField lang={lang} label={t(lang, 'name')} value={name} render={(n) => candidateName(n, lang)} random={() => randomName(Math.random)} onChange={setName} />
          <div className="preview"><SpeciesDot species={species} size={22} /> <LongName text={candidateName(name, lang)} /> · <PartyBadge p={s.user.party} lang={lang} /></div>
          <div className="row left">
            <button
              className="btn"
              disabled={'custom' in name && !!nameProblem(name.custom)}
              onClick={() => void run(async () => {
                if (editId) await api('/nominate/edit', { id: editId, species, name: toWire(name) });
                else await api('/nominate', { species, name: toWire(name) });
                reset();
              })}
            >
              ⭐ {t(lang, editId ? 'saveNominee' : mine.length ? 'nominateAnother' : 'nominate')}
            </button>
            {editId && <button className="btn ghost" onClick={reset}>{t(lang, 'cancel')}</button>}
          </div>
        </div>
      )}
      {!canAdd && !editId && <p className="muted small">{t(lang, 'nomFull', { k: MAX_OWN_NOMS })}</p>}
      {s.nominations.length > 0 && <div className="small caps">{t(lang, 'poolShort')}</div>}
      {s.nominations.map((n) => (
        <div key={n.key} className={'nom' + (n.nom.by === s.username ? ' me' : '')}>
          <span className="qpos">{n.position}</span>
          <NomIdentity
            mine={n.nom.by === s.username}
            species={n.nom.species}
            name={showName(candidateName(n.nom.name, lang), lang)}
            party={showParty(n.nom.party, lang)}
            meta={`u/${n.nom.by} · ${t(lang, 'seconds', { n: n.seconds })}`}
          />
          <div className="nom-actions">
            {!s.mySecond && n.nom.by !== s.username && <button className="btn tiny" onClick={() => void run(() => api('/second', { key: n.key }))}>{t(lang, 'second')}</button>}
            {s.mySecond === n.key && <span>✔</span>}
          </div>
        </div>
      ))}
    </section>
  );
};

/** Free text (max MAX_NAME_LEN chars) with a 🎲 word-bank button. Word-bank picks stay bilingual until edited. */
type AnyRef = NameRef | PartyRef;
const toWire = <T extends AnyRef,>(r: T): T => ('custom' in r ? ({ custom: cleanName(r.custom) } as T) : r);
const NameField = <T extends AnyRef,>({ lang, label, value, render, random, onChange }: {
  lang: Lang; label: string; value: T; render: (r: T) => string; random: () => T; onChange: (r: T) => void;
}) => {
  const text = 'custom' in value ? value.custom : render(value);
  const problem = 'custom' in value ? nameProblem(value.custom) : null;
  const len = [...cleanName(text)].length;
  return (
    <label className="namefield">{label}
      <div className="row tight">
        <input type="text" value={text} maxLength={MAX_NAME_LEN * 3} placeholder={t(lang, 'typeName')}
          onChange={(ev) => onChange({ custom: ev.target.value } as T)} />
        <button type="button" className="btn ghost tiny" title={t(lang, 'randomName')} onClick={() => onChange(random())}>🎲</button>
      </div>
      <span className={'small ' + (problem && problem !== 'empty' ? 'bad' : 'muted')}>
        {len}/{MAX_NAME_LEN}{problem && problem !== 'empty' ? ' · ' + t(lang, ('why_' + problem) as 'why_empty') : ''}
      </span>
    </label>
  );
};

/** t71u: detailed rules live here, collapsed by default (tap a heading to expand). */
const HelpSheet = ({ lang, onClose, onReplay }: { lang: Lang; onClose: () => void; onReplay?: (() => void) | undefined }) => {
  const openAll = IS_MOCK && new URLSearchParams(location.search).get('help') === 'open';
  const sections: { title: Key; body: string }[] = [
    { title: 'helpPolicies', body: t(lang, 'helpPoliciesBody') },
    { title: 'helpElection', body: t(lang, 'helpElectionBody') },
    { title: 'helpSpecial', body: t(lang, 'helpSpecialBody') },
    { title: 'helpRoster', body: t(lang, 'helpRosterBody', { k: MAX_OWN_NOMS, m: MAX_CANDIDATES }) },
  ];
  return (
    <Modal onClose={onClose}>
      <div className="help-sheet">
        <div className="help-head">
          <span className="guide-no">No.000</span>
          <h2 className="note help-title">{t(lang, 'helpTitle')}</h2>
        </div>
        <hr className="guide-rule" />
        {sections.map((sec) => (
          <details key={sec.title} className="help-sec" open={openAll}>
            <summary>{t(lang, sec.title)}</summary>
            <p>{sec.body}</p>
          </details>
        ))}
        {onReplay && <div className="row"><button className="link" onClick={onReplay}>{t(lang, 'onbReplay')}</button></div>}
        <div className="row"><button className="btn" onClick={onClose}>{t(lang, 'close')}</button></div>
      </div>
    </Modal>
  );
};

const Modal = ({ children, onClose, className }: { children: ReactNode; onClose: () => void; className?: string | undefined }) => (
  <div className="modal-bg" onClick={onClose}>
    <div className={className ? 'modal ' + className : 'modal'} onClick={(ev) => ev.stopPropagation()}>{children}</div>
  </div>
);
const NameEditor = ({ lang, title, initial, onSave, onClose, onReset }: {
  lang: Lang; title: string; initial: NameRef; onSave: (n: NameRef) => void; onClose: () => void; onReset: () => void;
}) => {
  const [n, setN] = useState(initial);
  return (
    <Modal onClose={onClose}>
      <div className="card-title">✎ {title}</div>
      <div className="form"><NameField lang={lang} label={t(lang, 'name')} value={n} render={(x) => candidateName(x, lang)} random={() => randomName(Math.random)} onChange={setN} /></div>
      <div className="preview big"><LongName text={candidateName(n, lang)} /></div>
      <div className="row">
        <button className="btn ghost" onClick={onReset}>{t(lang, 'reset')}</button>
        <button className="btn ghost" onClick={onClose}>{t(lang, 'cancel')}</button>
        <button className="btn" disabled={'custom' in n && !!nameProblem(n.custom)} onClick={() => onSave(toWire(n))}>{t(lang, 'save')}</button>
      </div>
    </Modal>
  );
};
const PartyEditor = ({ lang, initial, onSave, onClose }: { lang: Lang; initial: PartyRef; onSave: (p: PartyRef) => void; onClose: () => void }) => {
  const [p, setP] = useState(initial);
  return (
    <Modal onClose={onClose}>
      <div className="card-title">✎ {t(lang, 'yourParty')}</div>
      <div className="form"><NameField lang={lang} label={t(lang, 'yourParty')} value={p} render={(x) => partyName(x, lang)} random={() => randomParty(Math.random)} onChange={setP} /></div>
      <div className="preview big"><PartyBadge p={p} lang={lang} /></div>
      <div className="row">
        <button className="btn ghost" onClick={onClose}>{t(lang, 'cancel')}</button>
        <button className="btn" disabled={'custom' in p && !!nameProblem(p.custom)} onClick={() => onSave(toWire(p))}>{t(lang, 'save')}</button>
      </div>
    </Modal>
  );
};

const Hall = ({ s, lang }: { s: StateResponse; lang: Lang }) => {
  const myAvatar = useAvatar();
  const isMine = (pid: string) => pid === `nom:${s.username}` || pid.startsWith(`nom:${s.username}#`);
  return (
  <main>
    {s.speciesWins.length > 0 && (
      <section className="card">
        <div className="card-title">🌐 {t(lang, 'speciesWinsTitle')}</div>
        {s.speciesWins.map((w, i) => (
          <div className="standing" key={w.species}>
            <span className="rank">{i + 1}</span>
            <span><SpeciesDot species={w.species} size={22} /> {SPECIES_BY_ID[w.species]?.name[lang] ?? w.species}</span>
            <b className="pts">{t(lang, 'wins', { n: w.wins })}</b>
          </div>
        ))}
      </section>
    )}
    <div className="small caps">{t(lang, 'myHall')}</div>
    {!s.hall.length && <p className="muted center-text">{t(lang, 'hallEmpty')}</p>}
    {s.hall.map((h) => (
      <section className="card hall" key={h.round}>
        <Portrait species={h.species} mood="happy" small avatar={isMine(h.pid) ? myAvatar : null} />
        <div>
          <div className="small caps">{t(lang, 'round', { n: h.number })}{h.at ? ` · ${new Date(h.at).toLocaleDateString(lang === 'zh' ? 'zh-TW' : 'en')}` : ''}</div>
          <b><LongName text={showName(candidateName(h.name, lang), lang)} /></b> <span className="muted small">{SPECIES_BY_ID[h.species]!.name[lang]}</span> <TierBadge tier={SPECIES_BY_ID[h.species]!.tier} lang={lang} />
          {(s.records[h.pid] ?? 0) > 0 && <span className="record">🚔 {t(lang, 'record', { n: s.records[h.pid]! })}</span>}
          <div><PartyBadge p={h.party} lang={lang} /></div>
          <div className="small">⚖️ {q(POLICY_BY_ID[h.law]?.text[lang] ?? '', lang)}</div>
        </div>
      </section>
    ))}
  </main>
  );
};
/** "My corner": my avatar (stored only in this browser) and my own policies. */
const MyCorner = ({ s, lang, run, setToast }: { s: StateResponse; lang: Lang; run: (fn: () => Promise<unknown>) => Promise<void>; setToast: (m: string) => void }) => {
  const avatar = useAvatar();
  const [text, setText] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const mine = s.customPolicies;
  const len = [...cleanName(text)].length;
  const tooLong = len > MAX_POLICY_LEN;
  const full = mine.length >= MAX_CUSTOM_POLICIES && !editId;
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const bad = await saveAvatar(file);
    if (bad) setToast(t(lang, ('av_' + bad) as 'av_type', { mb: Math.round(MAX_AVATAR_BYTES / 1048576) }));
    else setToast(t(lang, 'av_saved'));
  };
  const submit = () =>
    void run(async () => {
      if (editId) await api('/policies/edit', { id: editId, text });
      else await api('/policies', { text });
      setText('');
      setEditId(null);
    });
  return (
    <main>
      <section className="card">
        <div className="card-title">🖼️ {t(lang, 'avTitle')}</div>
        <div className="av-row">
          <div className="av-preview">
            {avatar ? <img src={avatar} alt="" className="avatar-img" draggable={false} /> : <span className="av-empty">🙂</span>}
          </div>
          <div className="av-actions">
            <label className="btn tiny">
              {t(lang, avatar ? 'avChange' : 'avUpload')}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden
                onChange={(ev) => { void pick(ev.target.files?.[0]); ev.target.value = ''; }} />
            </label>
            {avatar && <button className="btn tiny ghost" onClick={() => void clearAvatar().then(() => setToast(t(lang, 'av_removed')))}>{t(lang, 'avRemove')}</button>}
          </div>
        </div>
        <p className="muted small">{t(lang, 'avHint', { mb: Math.round(MAX_AVATAR_BYTES / 1048576) })}</p>
      </section>

      <section className="card" id="mypolicies">
        <div className="card-title">📜 {t(lang, 'cpTitle', { n: mine.length, k: MAX_CUSTOM_POLICIES })}</div>
        <p className="muted small">{t(lang, 'cpHint')}</p>
        {mine.length === 0 && <p className="muted small">{t(lang, 'cpEmpty')}</p>}
        {mine.map((p) => (
          <div key={p.id} className={'nom me' + (editId === p.id ? ' editing' : '')}>
            <span className="nom-who"><span className="nom-text"><span className="nom-name cp-text">{p.text}</span></span></span>
            <div className="nom-actions">
              <button className="btn tiny ghost" aria-label={t(lang, 'cpEdit')} onClick={() => { setEditId(p.id); setText(p.text); }}>✎</button>
              <button className="btn tiny ghost" aria-label={t(lang, 'cpDelete')} onClick={() => void run(async () => { await api('/policies/remove', { id: p.id }); if (editId === p.id) { setEditId(null); setText(''); } })}>🗑</button>
            </div>
          </div>
        ))}
        {full && <p className="muted small">{t(lang, 'cpFull', { k: MAX_CUSTOM_POLICIES })}</p>}
        {!full && (
          <div className="form">
            {editId && <div className="small strong">✎ {t(lang, 'cpEdit')}</div>}
            <label className="namefield">{t(lang, 'cpLabel')}
              <input type="text" value={text} maxLength={MAX_POLICY_LEN * 3} placeholder={t(lang, 'cpPlaceholder')} onChange={(ev) => setText(ev.target.value)} />
              <span className={'small ' + (tooLong ? 'bad' : 'muted')}>{len}/{MAX_POLICY_LEN}</span>
            </label>
            <div className="row left">
              <button className="btn" disabled={!len || tooLong} onClick={submit}>{t(lang, editId ? 'save' : 'cpAdd')}</button>
              {editId && <button className="btn ghost" onClick={() => { setEditId(null); setText(''); }}>{t(lang, 'cancel')}</button>}
            </div>
          </div>
        )}
      </section>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
