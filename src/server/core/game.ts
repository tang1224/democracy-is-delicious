import type { Store } from './store';
import { addDays, addRounds, AUDIT_CHANCE, bestPoll, CHEAT_CHANCE, COMMUNITY_CHANCE, COMMUNITY_SLOTS, dayOf, generateElection, hashStr, MAX_CANDIDATES, PLATFORM_SIZE, pollScore, randomName, randomParty, RECOUNT_FIND_BASE, RECOUNT_FIND_MAX, RECOUNT_FIND_STEP, rng, roundBefore, roundId, roundUser, simulateVoters, tally, MAX_OWN_NOMS, nomPid, OWN_PER_ROUND, PLAYER_SLOTS, YOU } from '../../shared/engine';
import type { VoterBreakdown } from '../../shared/engine';
import type { Arrest, Election, ElectionResult, Nomination, RosterInfo } from '../../shared/engine';
import { cleanName, nameProblem } from '../../shared/names';
import { ACTIVE_SPECIES, SPECIES_BY_ID, BALLOT_NOTES_FORGED, BALLOT_NOTES_VALID, validName, validParty } from '../../shared/content';
import type { Lang, NameRef, PartyRef } from '../../shared/content';
import type { Ballot, ClosedRound, HallEntry, NominationView, PartyStanding, RecountBallot, RecountReport, StateResponse, UserData } from '../../shared/api';

const j = <T,>(s: string | undefined): T | null => (s ? (JSON.parse(s) as T) : null);
const KINGMAKER_BONUS = 25;

export class GameError extends Error {}

export const getUser = async (store: Store, username: string): Promise<UserData> => {
  const u = j<UserData>(await store.get(`user:${username}`));
  if (u) return u;
  return { party: randomParty(rng(hashStr('party:' + username))), streak: 0, kingmaker: 0, points: 0, nicknames: {} };
};
const saveUser = async (store: Store, username: string, u: UserData) => {
  await store.set(`user:${username}`, JSON.stringify(u));
  await store.zAdd('parties', { member: username, score: u.points });
};

export const getElection = async (store: Store, round: string) => j<Election>(await store.get(`election:${round}`));
export const getResult = async (store: Store, round: string) => j<ElectionResult>(await store.get(`result:${round}`));

// Each player's rounds are their own "world": criminal records, bans and the hall of fame live per world.
const recordsKey = (round: string) => `records:${roundUser(round)}`;
const hallKey = (round: string) => `hall:${roundUser(round)}`;
type RecordEntry = { arrests: number; bannedThrough?: string; log: { round: string; how: string; fake: number }[] };
const getRecord = async (store: Store, round: string, pid: string) =>
  j<RecordEntry>(await store.hGet(recordsKey(round), pid)) ?? { arrests: 0, log: [] };

const rosterInfo = async (store: Store, round: string): Promise<RosterInfo> => {
  const all = await store.hGetAll(recordsKey(round));
  const banned = new Set<string>();
  const records: Record<string, number> = {};
  for (const [pid, raw] of Object.entries(all)) {
    const r = JSON.parse(raw) as RecordEntry;
    records[pid] = r.arrests;
    if (r.bannedThrough && !roundBefore(r.bannedThrough, round)) banned.add(pid);
  }
  return { banned, records };
};

/** Arrest a cheater of round `cheatRound`: barred from the next round (disqualified if already on its ballot),
 *  eligible again the round after, criminal record forever. */
const arrest = async (store: Store, pid: string, cheatRound: string, how: Arrest['how'], fake: number) => {
  const rec = await getRecord(store, cheatRound, pid);
  rec.arrests += 1;
  rec.bannedThrough = addRounds(cheatRound, 1);
  rec.log.push({ round: cheatRound, how, fake });
  await store.hSet(recordsKey(cheatRound), { [pid]: JSON.stringify(rec) });
  const next = await getElection(store, rec.bannedThrough);
  if (next) {
    let changed = false;
    for (const c of next.candidates) if (c.pid === pid) { c.disqualified = true; c.record = rec.arrests; changed = true; }
    if (changed) await store.set(`election:${rec.bannedThrough}`, JSON.stringify(next));
  }
};

type FraudMap = Record<string, { fake: number; caught: boolean }>;
const getFraud = async (store: Store, round: string) => j<FraudMap>(await store.get(`fraud:${round}`)) ?? {};
const caughtFake = (f: FraudMap) => Object.fromEntries(Object.entries(f).filter(([, v]) => v.caught).map(([k, v]) => [k, v.fake]));
const uncaughtFake = (f: FraudMap) => Object.fromEntries(Object.entries(f).filter(([, v]) => !v.caught).map(([k, v]) => [k, v.fake]));

const hallEntry = (e: Election, result: ElectionResult): HallEntry => {
  const w = e.candidates.find((c) => c.id === result.winner)!;
  const row = result.candidates.find((c) => c.id === w.id)!;
  return { round: e.round, number: e.number, at: Date.now(), species: w.species, name: w.name, party: w.party, law: row.topPolicies[0]!, support: row.support, pid: w.pid, record: w.record };
};

// per-species ballots: hash `vs:<round>` field `<cid>|<species>` (species YOU = the player's own ballot)
const getVoters = async (store: Store, round: string): Promise<VoterBreakdown> => {
  const out: VoterBreakdown = {};
  for (const [k, v] of Object.entries(await store.hGetAll(`vs:${round}`))) {
    const [cid, sp] = k.split('|') as [string, string];
    (out[cid] ??= {})[sp] = Number(v);
  }
  return out;
};

// ---- nominations: a player may keep up to MAX_OWN_NOMS own-party nominees on a persistent roster
// (hash `noms`, key `<user>#<k>`, list `mynoms:<user>`) until they withdraw one. Each of the player's rounds
// randomly fields OWN_PER_ROUND (1) eligible nominee (skipping any banned for arrest this round). Every nominee
// also sits in a shared community pool (`nompool`, score = seconds) from which other players' rounds may draw.
const NOMS = 'noms';
const NOMPOOL = 'nompool';
const getNomByKey = async (store: Store, key: string) => j<Nomination>(await store.hGet(NOMS, key));
const myNomKeys = async (store: Store, user: string) => j<string[]>(await store.get(`mynoms:${user}`)) ?? [];
const getMyNoms = async (store: Store, user: string) => {
  const out: Nomination[] = [];
  for (const k of await myNomKeys(store, user)) {
    const n = await getNomByKey(store, k);
    if (n) out.push(n);
  }
  return out;
};
const saveNom = async (store: Store, n: Nomination) => store.hSet(NOMS, { [n.id!]: JSON.stringify(n) });
const pickNominees = async (store: Store, round: string, roster: RosterInfo): Promise<Nomination[]> => {
  const me = roundUser(round);
  const out: Nomination[] = [];
  const withParty = async (n: Nomination) => ({ ...n, party: (await getUser(store, n.by)).party }); // current party name
  // exactly one of MY roster, chosen at random among those not banned this round (前科 stays with the pid)
  const mine = (await getMyNoms(store, me)).filter((n) => SPECIES_BY_ID[n.species] && !roster.banned.has(nomPid(n)));
  const rOwn = rng(hashStr('own:' + round));
  const poolMine = [...mine];
  for (let i = 0; i < OWN_PER_ROUND && poolMine.length; i++) {
    const [pick] = poolMine.splice(Math.floor(rOwn() * poolMine.length), 1);
    if (pick) out.push(await withParty(pick));
  }
  const pool = (await store.zRange(NOMPOOL, 0, -1, { by: 'rank' })).filter((m) => !m.member.startsWith(me + '#') && !roster.banned.has(`nom:${m.member}`));
  const r = rng(hashStr('community:' + round));
  for (let slot = 0; slot < Math.min(COMMUNITY_SLOTS, PLAYER_SLOTS - out.length) && pool.length; slot++) {
    if (r() >= COMMUNITY_CHANCE) continue;
    const total = pool.reduce((a, m) => a + 1 + m.score, 0);
    let x = r() * total;
    const idx = pool.findIndex((m) => (x -= 1 + m.score) < 0);
    const [m] = pool.splice(idx < 0 ? 0 : idx, 1);
    const n = m ? await getNomByKey(store, m.member) : null;
    if (n && !out.some((o) => o.species === n.species)) out.push(await withParty(n));
  }
  return out;
};

/** Creates the election for `round` if missing (idempotent). Uses previous round's law + top nomination. */
export const ensureElection = async (store: Store, round: string): Promise<{ election: Election; created: boolean }> => {
  const existing = await getElection(store, round);
  if (existing) return { election: existing, created: false };
  const prev = addRounds(round, -1);
  const prevElection = await getElection(store, prev);
  let prevResult = await getResult(store, prev);
  if (prevElection && !prevResult) prevResult = await closeElection(store, prev);
  let law: Election['law'];
  if (prevElection && prevResult && prevResult.totalVotes > 0) {
    const w = prevElection.candidates.find((c) => c.id === prevResult!.winner)!;
    const top = prevResult.candidates.find((c) => c.id === w.id)!.topPolicies[0]!;
    law = { policy: top, winnerName: w.name, winnerSpecies: w.species };
  }
  const roster = await rosterInfo(store, round);
  const nominees = await pickNominees(store, round, roster);
  const election = generateElection(round, law, nominees, roster);
  await store.set(`election:${round}`, JSON.stringify(election));
  // secretly decide who cheats this round (system candidates only); never sent to clients
  const r = rng(hashStr('cheat:' + round));
  const fraud: FraudMap = {};
  for (const c of election.candidates) if (!c.nominatedBy && r() < CHEAT_CHANCE) fraud[c.id] = { fake: 0, caught: false };
  await store.set(`fraud:${round}`, JSON.stringify(fraud));
  return { election, created: true };
};

/** Tallies an election (cheaters stuff ballots; a random audit may catch them), writes result + hall, awards kingmakers. Idempotent. */
export const closeElection = async (store: Store, round: string): Promise<ElectionResult | null> => {
  const done = await getResult(store, round);
  if (done) return done;
  const e = await getElection(store, round);
  if (!e) return null;
  const votes = await store.hGetAll(`votes:${round}`);
  const real = Object.values(votes).reduce((a, b) => a + Number(b), 0);
  const fraud = await getFraud(store, round);
  const arrests: Arrest[] = [];
  const r = rng(hashStr('audit:' + round));
  for (const [cid, f] of Object.entries(fraud)) {
    f.fake = real > 0 ? Math.max(2, Math.ceil(real * 0.35)) : 0;
    if (f.fake > 0 && r() < AUDIT_CHANCE) {
      f.caught = true;
      const c = e.candidates.find((x) => x.id === cid)!;
      arrests.push({ cid, pid: c.pid, how: 'audit', fake: f.fake });
      await arrest(store, c.pid, round, 'audit', f.fake);
    }
  }
  await store.set(`fraud:${round}`, JSON.stringify(fraud));
  const result = tally(e, votes, await store.hGetAll(`push:${round}`), uncaughtFake(fraud), arrests, caughtFake(fraud), await getVoters(store, round));
  await store.set(`result:${round}`, JSON.stringify(result));
  if (result.totalVotes > 0) {
    await store.zAdd(hallKey(round), { member: JSON.stringify(hallEntry(e, result)), score: e.number });
    await store.zIncrBy('stats:wins', e.candidates.find((c) => c.id === result.winner)!.species, 1);
    const ballots = await store.hGetAll(`ballot:${round}`);
    for (const [user, raw] of Object.entries(ballots)) {
      const b = JSON.parse(raw) as Ballot;
      if (b.candidate !== result.winner) continue;
      const u = await getUser(store, user);
      u.kingmaker += 1;
      u.points += KINGMAKER_BONUS;
      await saveUser(store, user, u);
    }
  }
  return result;
};

/** 驗票: one recount per player per closed round. Shows a sample of ballots; may expose a cheater
 *  (chance grows with each recount of the same round). Catching the winner can overturn the result. */
export const recount = async (store: Store, username: string, round: string): Promise<RecountReport> => {
  if (roundUser(round) !== username) throw new GameError('Not your round');
  const e = await getElection(store, round);
  if (!e) throw new GameError('Nothing to recount');
  const before = await closeElection(store, round);
  if (!before || before.totalVotes === 0) throw new GameError('No ballots to recount');
  const mine = j<RecountReport>(await store.hGet(`recount:${round}`, username));
  if (mine) throw new GameError('You already requested a recount for this round');
  const n = await store.hIncrBy(`recountn:${round}`, 'n', 1);
  const fraud = await getFraud(store, round);
  const r = rng(hashStr(`recount:${round}:${username}`));
  const chance = Math.min(RECOUNT_FIND_MAX, RECOUNT_FIND_BASE + RECOUNT_FIND_STEP * (n - 1));
  // the most-stuffed uncaught cheater is the one most likely to be found
  const suspect = Object.entries(fraud).filter(([, f]) => !f.caught && f.fake > 0).sort((a, b) => b[1].fake - a[1].fake)[0];
  // sample ballots (anonymous): up to 5 real ballots, plus forged ones if fraud was found
  const ballots = Object.values(await store.hGetAll(`ballot:${round}`)).map((raw) => JSON.parse(raw) as Ballot);
  const sample: RecountBallot[] = shuffleR(r, ballots).slice(0, 4).map((b) => ({
    no: 1 + Math.floor(r() * Math.max(10, before.totalVotes * 3)),
    candidate: b.candidate,
    note: Math.floor(r() * BALLOT_NOTES_VALID.length),
    forged: false,
  }));
  let found: Arrest | null = null;
  let after = before;
  if (suspect && r() < chance) {
    const [cid, f] = suspect;
    f.caught = true;
    const c = e.candidates.find((x) => x.id === cid)!;
    found = { cid, pid: c.pid, how: 'recount', fake: f.fake, by: username };
    await arrest(store, c.pid, round, 'recount', f.fake);
    await store.set(`fraud:${round}`, JSON.stringify(fraud));
    for (let i = 0; i < 2; i++) sample.push({ no: 900 + Math.floor(r() * 99), candidate: cid, note: Math.floor(r() * BALLOT_NOTES_FORGED.length), forged: true });
    after = tally(e, await store.hGetAll(`votes:${round}`), await store.hGetAll(`push:${round}`), uncaughtFake(fraud), [...before.arrests, found], caughtFake(fraud), await getVoters(store, round));
    if (after.winner !== before.winner) {
      after.overturnedFrom = before.winner;
      // replace hall entry, and swap the law that the next round inherited
      const oldEntry = (await store.zRange(hallKey(round), 0, -1, { by: 'rank' })).find((m) => (JSON.parse(m.member) as HallEntry).round === round);
      if (oldEntry) await store.zRem(hallKey(round), [oldEntry.member]);
      await store.zAdd(hallKey(round), { member: JSON.stringify(hallEntry(e, after)), score: e.number });
      await store.zIncrBy('stats:wins', e.candidates.find((c2) => c2.id === before.winner)!.species, -1);
      await store.zIncrBy('stats:wins', e.candidates.find((c2) => c2.id === after.winner)!.species, 1);
      const next = await getElection(store, addRounds(round, 1));
      if (next) {
        const w = e.candidates.find((c2) => c2.id === after.winner)!;
        next.law = { policy: after.candidates.find((x) => x.id === w.id)!.topPolicies[0]!, winnerName: w.name, winnerSpecies: w.species };
        await store.set(`election:${next.round}`, JSON.stringify(next));
      }
    }
    await store.set(`result:${round}`, JSON.stringify(after));
  }
  const report: RecountReport = { round, recountNo: n, chance, sample: shuffleR(r, sample), found, overturned: after.winner !== before.winner, winner: after.winner };
  await store.hSet(`recount:${round}`, { [username]: JSON.stringify(report) });
  if (found) await store.zAdd(`recountlog:${round}`, { member: JSON.stringify({ by: username, found }), score: n });
  return report;
};
const shuffleR = <T,>(r: () => number, arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(r() * (i + 1));
    [a[i], a[k]] = [a[k]!, a[i]!];
  }
  return a;
};

/** The player's current round number (rounds are per player and untimed). */
export const currentRoundOf = async (store: Store, username: string) => roundId(username, (await getUser(store, username)).round ?? 1);

/** Secret ballot: the books stay on the server, but the client only gets totals + invalid reasons
 *  (no per-species breakdown, no voter species on a ballot — that would show who voted for whom). */
const publicResult = (r: ElectionResult): ElectionResult => ({
  ...r,
  count: r.count
    ? {
        issued: r.count.issued,
        inBox: r.count.inBox,
        valid: r.count.valid,
        invalid: r.count.invalid,
        unreturned: r.count.unreturned,
        invalidBallots: r.count.invalidBallots.map((b) => ({ cid: b.cid, reason: b.reason, note: b.note, species: '' })),
      }
    : r.count,
});
/** Voting closes the player's round at once: simulated voters fill the box, then it is tallied (audit, invalid ballots…). */
export const vote = async (store: Store, username: string, round: string, candidate: string, policies: string[]) => {
  if (roundUser(round) !== username) throw new GameError('Not your round');
  const e = (await ensureElection(store, round)).election;
  const c = e.candidates.find((x) => x.id === candidate);
  if (!c) throw new GameError('Unknown candidate');
  if (c.disqualified) throw new GameError('This candidate has been arrested. Votes are void.');
  const uniq = [...new Set(policies)];
  if (uniq.length !== PLATFORM_SIZE || !uniq.every((p) => c.policies.includes(p))) throw new GameError('Pick exactly 2 of this candidate’s policies');
  if (await store.hGet(`ballot:${round}`, username)) throw new GameError('You already voted this round');
  const ballot: Ballot = { candidate, policies: uniq, poll: pollScore(uniq, e.electorate) };
  await store.hSet(`ballot:${round}`, { [username]: JSON.stringify(ballot) });
  await store.hIncrBy(`votes:${round}`, candidate, 1);
  await store.hIncrBy(`vs:${round}`, `${candidate}|${YOU}`, 1);
  for (const p of uniq) await store.hIncrBy(`push:${round}`, `${candidate}:${p}`, 1);
  // all 18 species turn out around my ballot
  for (const [cid, bySp] of Object.entries(simulateVoters(e))) {
    for (const [sp, n] of Object.entries(bySp)) {
      await store.hIncrBy(`votes:${round}`, cid, n);
      await store.hIncrBy(`vs:${round}`, `${cid}|${sp}`, n);
    }
  }
  const u = await getUser(store, username);
  // streak counts consecutive UTC days with at least one vote
  const day = dayOf(Date.now());
  if (u.lastVoted !== day) u.streak = u.lastVoted === addDays(day, -1) ? u.streak + 1 : 1;
  u.lastVoted = day;
  u.points += ballot.poll;
  await saveUser(store, username, u);
  const result = await closeElection(store, round);
  if (!result) throw new GameError("Count failed");
  return { ballot, result: publicResult(result) };
};

/** "Next round": only after the current round has been voted on (and therefore closed). */
export const nextRound = async (store: Store, username: string) => {
  const u = await getUser(store, username);
  const cur = roundId(username, u.round ?? 1);
  if (!(await getResult(store, cur))) throw new GameError('ROUND:open');
  u.round = (u.round ?? 1) + 1;
  await saveUser(store, username, u);
  await ensureElection(store, roundId(username, u.round));
  return { round: u.round };
};

// ---- free-text names: clean, filter, audit ----
type NameKind = 'party' | 'nickname' | 'nominee';
export type NameLogEntry = { at: number; user: string; kind: NameKind; target?: string; raw: string; clean: string; ok: boolean; reason?: string; by?: string };
/** Audit trail of every free-text name submission (accepted or rejected) and every moderator reset, one zset per UTC day. */
export const logName = async (store: Store, e: NameLogEntry) =>
  store.zAdd(`namelog:${dayOf(e.at)}`, { member: JSON.stringify(e), score: e.at });

/** Server authority for free text: re-clean, re-check, log the original. Word-bank refs pass through. */
const acceptName = async <T extends NameRef | PartyRef>(store: Store, user: string, kind: NameKind, ref: T, target?: string): Promise<T> => {
  if (!ref || typeof ref !== 'object') throw new GameError('Invalid name');
  if (!('custom' in ref)) return ref;
  const raw = String((ref as { custom: unknown }).custom ?? '').slice(0, 500);
  const clean = cleanName(raw);
  const problem = nameProblem(clean);
  await logName(store, { at: Date.now(), user, kind, ...(target ? { target } : {}), raw, clean, ok: !problem, ...(problem ? { reason: problem } : {}) });
  if (problem) throw new GameError(`NAME:${problem}`);
  return { custom: clean } as T;
};

export const setParty = async (store: Store, username: string, rawParty: PartyRef) => {
  const party = await acceptName(store, username, 'party', rawParty);
  if (!validParty(party)) throw new GameError('Invalid party name');
  const u = await getUser(store, username);
  u.party = party;
  await saveUser(store, username, u);
};
export const setLang = async (store: Store, username: string, lang: Lang) => {
  const u = await getUser(store, username);
  u.lang = lang === 'zh' ? 'zh' : 'en';
  await saveUser(store, username, u);
};
/** Mark the first-play hint as seen. No-op for the shared 'guest' user or if already set. */
export const setOnboarded = async (store: Store, username: string) => {
  if (!username || username === 'guest') return;
  const u = await getUser(store, username);
  if (u.onboarded) return;
  u.onboarded = true;
  await saveUser(store, username, u);
};
/** Private nicknames: no per-round limit, any number of candidates can be renamed. */
export const setNickname = async (store: Store, username: string, round: string, candidate: string, rawName: NameRef | null) => {
  const name = rawName ? await acceptName(store, username, 'nickname', rawName, candidate) : null;
  if (name && !validName(name)) throw new GameError('Invalid name');
  const e = await getElection(store, round);
  const c = e?.candidates.find((x) => x.id === candidate);
  if (!c) throw new GameError('Unknown candidate');
  const u = await getUser(store, username);
  const key = c.pid; // nicknames follow the recurring politician
  if (name) u.nicknames[key] = name;
  else delete u.nicknames[key];
  await saveUser(store, username, u);
};

/** Own-party nomination: runs in the player's next round under their party, then stays in the community pool. */
export const nominate = async (store: Store, username: string, species: string, rawName: NameRef) => {
  if (!ACTIVE_SPECIES.some((s) => s.id === species)) throw new GameError('Unknown species');
  const keys = await myNomKeys(store, username);
  if (keys.length >= MAX_OWN_NOMS) throw new GameError('NOM:full');
  const name = await acceptName(store, username, 'nominee', rawName, species);
  if (!validName(name)) throw new GameError('Invalid name');
  const u = await getUser(store, username);
  const k = await store.hIncrBy('nomseq', username, 1);
  const id = `${username}#${k}`;
  await saveNom(store, { species, name, party: u.party, by: username, at: Date.now(), id, pending: true });
  await store.set(`mynoms:${username}`, JSON.stringify([...keys, id]));
  await store.zAdd(NOMPOOL, { member: id, score: 0 });
  return id;
};
/** Edit one of my nominees (species and/or name). Takes effect from their next appearance on a ballot. */
export const editNomination = async (store: Store, username: string, id: string, species: string, rawName: NameRef) => {
  const n = await getNomByKey(store, id);
  if (!n || n.by !== username) throw new GameError('Unknown nomination');
  if (!ACTIVE_SPECIES.some((s) => s.id === species)) throw new GameError('Unknown species');
  const name = await acceptName(store, username, 'nominee', rawName, species);
  if (!validName(name)) throw new GameError('Invalid name');
  await saveNom(store, { ...n, species, name });
};
/** Withdraw one of my nominees (from my queue and the community pool). */
export const removeNomination = async (store: Store, username: string, id: string) => {
  const n = await getNomByKey(store, id);
  if (!n || n.by !== username) throw new GameError('Unknown nomination');
  await store.set(`mynoms:${username}`, JSON.stringify((await myNomKeys(store, username)).filter((k) => k !== id)));
  await store.zRem(NOMPOOL, [id]);
  await store.hSet(NOMS, { [id]: '' });
};
/** Second (附議) another player's nominee; one per player per round. Seconds raise the chance they get drawn
 *  into other players' rounds. */
export const second = async (store: Store, username: string, round: string, key: string) => {
  const n = await getNomByKey(store, key);
  if (!n || (await store.zScore(NOMPOOL, key)) === undefined) throw new GameError('Unknown nomination');
  if (n.by === username) throw new GameError('NOM:own');
  if (await store.hGet(`second:${round}`, username)) throw new GameError('You already seconded a nomination this round');
  await store.hSet(`second:${round}`, { [username]: key });
  await store.zIncrBy(NOMPOOL, key, 1);
};

const closedRound = async (store: Store, username: string, round: string): Promise<ClosedRound | null> => {
  const e = await getElection(store, round);
  const r = e ? await getResult(store, round) : null;
  if (!e || !r) return null;
  return {
    election: e,
    result: publicResult(r),
    myBallot: j<Ballot>(await store.hGet(`ballot:${round}`, username)),
    myRecount: j<RecountReport>(await store.hGet(`recount:${round}`, username)),
    recounts: Number((await store.hGet(`recountn:${round}`, 'n')) ?? 0),
  };
};

export const getState = async (store: Store, username: string): Promise<StateResponse> => {
  const round = await currentRoundOf(store, username);
  const { election } = await ensureElection(store, round);
  const ballot = j<Ballot>(await store.hGet(`ballot:${round}`, username));
  const closed = ballot ? await closedRound(store, username, round) : null;
  const previous = await closedRound(store, username, addRounds(round, -1));
  const hall = (await store.zRange(hallKey(round), 0, 9, { by: 'rank', reverse: true })).map((m) => JSON.parse(m.member) as HallEntry);
  const top = await store.zRange('parties', 0, 9, { by: 'rank', reverse: true });
  const parties: PartyStanding[] = [];
  for (const t of top) parties.push({ user: t.member, party: (await getUser(store, t.member)).party, points: t.score });
  const pool = await store.zRange(NOMPOOL, 0, 7, { by: 'rank', reverse: true });
  const nominations: NominationView[] = [];
  for (const m of pool) {
    const nom = await getNomByKey(store, m.member);
    if (nom) nominations.push({ key: m.member, nom, seconds: m.score, position: nominations.length + 1 });
  }
  const speciesWins = (await store.zRange('stats:wins', 0, 4, { by: 'rank', reverse: true })).filter((m) => m.score > 0).map((m) => ({ species: m.member, wins: m.score }));
  const myNominations = await getMyNoms(store, username);
  const roster = await rosterInfo(store, round);
  const rosterBanned = myNominations.filter((n) => roster.banned.has(nomPid(n))).map((n) => n.id!);
  const onBallot = election.candidates.some((c) => c.nominatedBy === username);
  return {
    type: 'state',
    username,
    current: round,
    election,
    ballot,
    closed,
    previous,
    hall,
    speciesWins,
    parties,
    nominations,
    myNominations,
    rosterBanned,
    rosterBlocked: myNominations.length > 0 && !onBallot && rosterBanned.length === myNominations.length,
    mySecond: (await store.hGet(`second:${round}`, username)) ?? null,
    user: await (async () => {
      const u = await getUser(store, username);
      // returning players (already voted) shouldn't see the first-play hint even in a fresh WebView
      if (!u.onboarded && username !== 'guest' && (ballot || previous)) {
        u.onboarded = true;
        await saveUser(store, username, u);
      }
      return u;
    })(),
    records: Object.fromEntries(Object.entries(await store.hGetAll(recordsKey(round))).map(([k2, v]) => [k2, (JSON.parse(v) as { arrests: number }).arrests])),
  };
};

export { bestPoll, MAX_CANDIDATES };

/** Moderator: put a player's public names back to defaults (party name and/or nominee name).
 *  Rewrites the player's nominations, ballots built from them, and hall entries. Logged for audit. */
export const modResetNames = async (store: Store, mod: string, target: string, what: { party: boolean; nominee: boolean }) => {
  const user = target.replace(/^\/?u\//i, '').trim();
  if (!user) throw new GameError('No username');
  const changes: string[] = [];
  const defParty = randomParty(rng(hashStr('party:' + user)));
  const defName = randomName(rng(hashStr('nomname:' + user)));
  const isCustom = (x: NameRef | PartyRef) => 'custom' in x;
  if (what.party) {
    const u = await getUser(store, user);
    if (isCustom(u.party)) {
      await logName(store, { at: Date.now(), user, kind: 'party', raw: (u.party as { custom: string }).custom, clean: '', ok: false, reason: 'mod-reset', by: mod });
      changes.push('party');
    }
    u.party = defParty;
    await saveUser(store, user, u);
  }
  const oldNames = new Set<string>();
  for (const nom of await getMyNoms(store, user)) {
    if (what.nominee && isCustom(nom.name)) {
      oldNames.add((nom.name as { custom: string }).custom);
      await logName(store, { at: Date.now(), user, kind: 'nominee', raw: (nom.name as { custom: string }).custom, clean: '', ok: false, reason: 'mod-reset', by: mod });
    }
    const fixed = { ...nom, ...(what.nominee ? { name: defName } : {}), ...(what.party ? { party: defParty } : {}) };
    if (JSON.stringify(fixed) !== JSON.stringify(nom)) { await saveNom(store, fixed); changes.push('nomination ' + nom.id); }
  }
  const isMine = (pid: string) => pid === `nom:${user}` || pid.startsWith(`nom:${user}#`);
  // the player's own current and previous rounds (other players' already-open rounds keep their copy until they move on)
  const cur = await currentRoundOf(store, user);
  for (const r of [addRounds(cur, -1), cur]) {
    const e = await getElection(store, r);
    if (!e) continue;
    let changed = false;
    for (const c of e.candidates) {
      if (!isMine(c.pid)) continue;
      if (what.nominee && 'custom' in c.name) oldNames.add(c.name.custom);
      if (what.nominee) c.name = defName;
      if (what.party) c.party = defParty;
      changed = true;
    }
    if (what.nominee && e.law && 'custom' in e.law.winnerName && oldNames.has(e.law.winnerName.custom)) {
      e.law.winnerName = defName;
      changed = true;
    }
    if (changed) { await store.set(`election:${r}`, JSON.stringify(e)); changes.push(`ballot #${e.number}`); }
  }
  const hall = await store.zRange(hallKey(cur), 0, -1, { by: 'rank' });
  for (const m of hall) {
    const h = JSON.parse(m.member) as HallEntry;
    if (!isMine(h.pid)) continue;
    const fixed = { ...h, ...(what.nominee ? { name: defName } : {}), ...(what.party ? { party: defParty } : {}) };
    await store.zRem(hallKey(cur), [m.member]);
    await store.zAdd(hallKey(cur), { member: JSON.stringify(fixed), score: m.score });
    changes.push(`hall #${h.number}`);
  }
  return { user, changes };
};
