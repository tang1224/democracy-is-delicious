import { ACTIVE_SPECIES, SPECIES_BY_ID, POLICY_BY_ID, FIRST_NAMES, EPITHETS, PARTY_ADJ, PARTY_THING, PARTY_ORG, DISTRICTS, TIERS } from './content';
import type { NameRef, PartyRef } from './content';

export const MAX_CANDIDATES = 5;
export const AUTO_CANDIDATES = 4; // NPC-only rounds
export const PLAYER_SLOTS = 3; // at most 3 player-nominated candidates per round (own + community); NPCs fill the rest up to MAX_CANDIDATES
export const MIN_CANDIDATES = 3;
export const PLATFORM_SIZE = 2;
// ===== Rounds are NOT timed (v0.7). Each player has their own sequence of rounds ("world"): a round closes the
// moment the player votes (simulated voters of every species fill the box around that vote), the counting
// ceremony plays, and the next round starts only when the player presses "Next round". =====
/** Simulated voters per round (other species, other districts' busybodies…). */
export const NPC_VOTERS_MIN = 30;
export const NPC_VOTERS_MAX = 90;
/** District residents add this many voters in total (by electorate weight); every one of the 18 species also
 *  sends 1–3 voters from out of district, scaled by its tier's turnout. */
export const RESIDENT_VOTERS = 30;
/** Voters per species = base × (0.5 + 0.5 × turnout). >1 means that tier rallies extra voters (t88u balance: 12 of 18 species are small critters,
 *  so lone humans/aliens need a bigger turnout to stay winnable; tuned with tools/sim-balance.ts). */
export const TIER_TURNOUT: Record<string, number> = { human: 1.65, livestock: 0.65, small: 0.9, predator: 0.65, alien: 0.8 };
/** How strongly each tier votes its own interest (policy effects on itself) vs. vibes (noise). */
export const TIER_SELF_INTEREST: Record<string, number> = { predator: 1.5, human: 1.2, livestock: 1, small: 1, alien: 0.6 };
/** A simulated voter's soft spot for a candidate of its own species, and the vibes noise added to every score. */
export const SELF_KIND_BONUS = 2;
export const VOTER_NOISE = 3;
/** The player's own ballot is stored under this pseudo-species in per-species breakdowns. */
export const YOU = 'you';
/** Own-party nominees a player may keep on their roster (until they withdraw one). */
export const MAX_OWN_NOMS = 3;
/** How many of the player’s own roster run each round: exactly one eligible nominee, chosen at random. */
export const OWN_PER_ROUND = 1;
/** Community nominees (other players' candidates) that may be drawn into a player's round, besides their own. */
export const COMMUNITY_SLOTS = 2;
export const COMMUNITY_CHANCE = 0.5; // chance per community slot
/** Politicians per species in the recurring roster (so arrests and criminal records follow a character). */
export const ROSTER_SIZE = 3;
/** Chance a system candidate cheats in a round; chance a random audit catches a cheater at closing. */
export const CHEAT_CHANCE = 0.2;
export const AUDIT_CHANCE = 0.15;
/** Chance a recount finds an (uncaught) cheater. One recount per round (rounds are per player now). */
export const RECOUNT_FIND_BASE = 0.5;
export const RECOUNT_FIND_STEP = 0.1;
export const RECOUNT_FIND_MAX = 0.8;
/** Support penalty per arrest on the record ("voters remember"). */
export const RECORD_PENALTY = 0.03;
/** Underdog bonus added to final support, by food-chain tier (lower tiers get a boost). */
export const UNDERDOG_BONUS: Record<string, number> = { alien: 0, human: 0, predator: 0.01, livestock: 0.015, small: 0.02 };

export type Candidate = {
  id: string;
  pid: string; // politician id: `${species}#${n}` for roster members, `nom:${by}` for People's Candidates
  record: number; // arrests on record when the round opened (criminal-record badge)
  disqualified?: boolean; // arrested during this round: votes are void
  species: string;
  name: NameRef;
  party: PartyRef;
  policies: string[];
  nominatedBy?: string;
};
export type Electorate = { species: string; weight: number }[];
export type Election = {
  round: string; // round id `r:<username>:<n>` (each player has their own rounds)
  number: number; // the player's round #n
  district: number;
  electorate: Electorate;
  candidates: Candidate[];
  law?: { policy: string; winnerName: NameRef; winnerSpecies: string };
};
export type Nomination = { species: string; name: NameRef; party: PartyRef; by: string; at?: number; id?: string; pending?: boolean };
/** Politician id of a People's Candidate: one per nomination (`nom:<user>#<k>`), legacy single nominee `nom:<user>`. */
export const nomPid = (n: Pick<Nomination, 'by' | 'id'>) => (n.id ? `nom:${n.id}` : `nom:${n.by}`);
/** Ballots per candidate per voter species (YOU = the player's own ballot). */
export type VoterBreakdown = Record<string, Record<string, number>>;
export type CandidateResult = { id: string; votes: number; voteShare: number; appeal: number; underdog: number; support: number; topPolicies: string[] };
export type Arrest = { cid: string; pid: string; how: 'audit' | 'recount'; fake: number; by?: string };
export type ElectionResult = {
  round: string;
  winner: string;
  totalVotes: number;
  candidates: CandidateResult[];
  arrests: Arrest[];
  overturnedFrom?: string; // previous winner id if a recount flipped the result
  count?: BallotCount; // 唱票 ceremony data (persisted so the reveal, results and recount agree)
};

/** Ballot accounting for the counting ceremony. Invariants (tested):
 *  issued = inBox + unreturned;  inBox = valid + invalid;  valid = Σ candidate votes. */
export type InvalidReason = 'spoiled' | 'forged' | 'disqualified';
export type InvalidBallot = { cid: string; reason: InvalidReason; species: string; note: number };
export type BallotCount = { issued: number; inBox: number; valid: number; invalid: number; unreturned: number; invalidBallots: InvalidBallot[]; breakdown?: VoterBreakdown };
export const SPOIL_RATE = 0.08; // share of real ballots that get spoiled (paw prints, chewing…)
export const UNRETURNED_RATE = 0.05; // took a ballot, wandered off (it's a nature documentary out there)

// ---- seeded RNG ----
export const hashStr = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = <T,>(r: () => number, arr: readonly T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

// ---- per-player round ids: r:<username>:<n> ----
export const roundId = (user: string, n: number) => `r:${user}:${n}`;
export const roundNo = (round: string): number => Number(round.slice(round.lastIndexOf(':') + 1)) || 0;
export const roundUser = (round: string): string => round.slice(2, round.lastIndexOf(':'));
export const addRounds = (round: string, k: number): string => roundId(roundUser(round), roundNo(round) + k);
export const roundBefore = (a: string, b: string) => roundNo(a) < roundNo(b);
export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date: string, n: number): string =>
  new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export const randomName = (r: () => number): NameRef => ({
  first: Math.floor(r() * FIRST_NAMES.length),
  epithet: Math.floor(r() * EPITHETS.length),
});
export const randomParty = (r: () => number): PartyRef => ({
  adj: Math.floor(r() * PARTY_ADJ.length),
  thing: Math.floor(r() * PARTY_THING.length),
  org: Math.floor(r() * PARTY_ORG.length),
});

export const rosterName = (pid: string): { name: NameRef; party: PartyRef } => {
  const r = rng(hashStr('politician:' + pid));
  return { name: randomName(r), party: randomParty(r) };
};
export type RosterInfo = { banned: Set<string>; records: Record<string, number> };

/** When a player's own nominee goes up for election: draw PLATFORM_SIZE+1 (3) policies at random from the player's custom pool,
 *  and fill any missing slots with the species' default policies. Seeded by round + politician, so reloads give the same ballot. */
const ownPolicies = (round: string, pid: string, defaults: string[], customPool: string[]): string[] => {
  if (!customPool.length) return defaults;
  const r = rng(hashStr('custom-draw:' + round + ':' + pid));
  const drawn = shuffle(r, customPool).slice(0, defaults.length);
  return shuffle(r, [...drawn, ...defaults.slice(0, defaults.length - drawn.length)]);
};

/** Slot rule: up to PLAYER_SLOTS player nominees (already picked from the queue by the server), then NPCs fill to
 *  MAX_CANDIDATES (or AUTO_CANDIDATES when no player runs). Always >= MIN_CANDIDATES. */
export const generateElection = (round: string, law?: Election['law'], nominees: Nomination[] = [], roster: RosterInfo = { banned: new Set(), records: {} }, customPool: string[] = []): Election => {
  const r = rng(hashStr('species-election:' + round));
  const district = Math.floor(r() * DISTRICTS.length);
  const ids = shuffle(r, ACTIVE_SPECIES.map((s) => s.id));

  // candidates: player nominees first (max PLAYER_SLOTS), then NPC roster politicians
  const candidates: Candidate[] = [];
  const used = new Set<string>();
  const players = nominees.filter((n) => SPECIES_BY_ID[n.species] && !roster.banned.has(nomPid(n))).slice(0, PLAYER_SLOTS);
  for (const nominee of players) {
    used.add(nominee.species);
    const pid = nomPid(nominee);
    candidates.push({
      id: 'c' + candidates.length,
      pid,
      record: roster.records[pid] ?? 0,
      species: nominee.species,
      name: nominee.name,
      party: nominee.party,
      policies: ownPolicies(round, pid, shuffle(r, SPECIES_BY_ID[nominee.species]!.policies.map((x) => x.id)), customPool),
      nominatedBy: nominee.by,
    });
  }
  // food-chain spread: first one species per tier (random tier order), then fill
  const byTier = shuffle(r, TIERS.map((t) => t.id)).map((tier) => ids.find((id) => SPECIES_BY_ID[id]!.tier === tier)).filter((x): x is string => !!x);
  for (const sid of [...byTier, ...ids]) {
    if (candidates.length >= (players.length ? MAX_CANDIDATES : AUTO_CANDIDATES)) break;
    if (used.has(sid)) continue;
    // pick a roster politician of this species who is not currently barred
    const free = shuffle(r, Array.from({ length: ROSTER_SIZE }, (_, i) => `${sid}#${i}`)).filter((pid) => !roster.banned.has(pid));
    const pid = free[0];
    if (!pid) continue;
    used.add(sid);
    const who = rosterName(pid);
    candidates.push({
      id: 'c' + candidates.length,
      pid,
      record: roster.records[pid] ?? 0,
      species: sid,
      name: who.name,
      party: who.party,
      policies: shuffle(r, SPECIES_BY_ID[sid]!.policies.map((x) => x.id)),
    });
  }
  // shuffle display order so the nominee isn't always first
  const ordered = shuffle(r, candidates);

  // electorate: 5 voter species, mostly overlapping with candidates' victims/beneficiaries
  const voterSpecies = shuffle(r, ids).slice(0, 5);
  let raw = voterSpecies.map(() => 0.4 + r());
  if (law) {
    const ls = POLICY_BY_ID[law.policy]?.species;
    const idx = ls ? voterSpecies.indexOf(ls) : -1;
    if (idx >= 0) raw[idx] = raw[idx]! * 1.5;
    else if (ls) {
      voterSpecies[4] = ls;
      raw[4] = 1.2;
    }
  }
  const sum = raw.reduce((a, b) => a + b, 0);
  raw = raw.map((x) => x / sum);
  const electorate: Electorate = voterSpecies
    .map((s, i) => ({ species: s, weight: Math.round(raw[i]! * 100) }))
    .sort((a, b) => b.weight - a.weight);
  const drift = 100 - electorate.reduce((a, b) => a + b.weight, 0);
  electorate[0]!.weight += drift;

  return { round, number: roundNo(round), district, electorate, candidates: ordered, ...(law ? { law } : {}) };
};

export const appeal = (policyId: string, electorate: Electorate): number => {
  const pol = POLICY_BY_ID[policyId];
  if (!pol) return 0;
  return electorate.reduce((acc, e) => acc + (e.weight / 100) * ((pol.effects[e.species] ?? 0) / 3), 0);
};
export const pollScore = (policyIds: string[], electorate: Electorate): number => {
  if (!policyIds.length) return 0;
  const avg = policyIds.reduce((a, id) => a + appeal(id, electorate), 0) / policyIds.length;
  return Math.max(0, Math.min(100, Math.round(50 + 80 * avg)));
};
export const bestPoll = (e: Election): { candidate: string; policies: string[]; poll: number } => {
  let best = { candidate: '', policies: [] as string[], poll: -1 };
  for (const c of e.candidates) {
    for (let i = 0; i < c.policies.length; i++)
      for (let j = i + 1; j < c.policies.length; j++) {
        const ps = [c.policies[i]!, c.policies[j]!];
        const s = pollScore(ps, e.electorate);
        if (s > best.poll) best = { candidate: c.id, policies: ps, poll: s };
      }
  }
  return best;
};

/** fake = uncaught ballot-stuffing votes per candidate (they count!); arrests = caught cheaters (their fake votes are removed). */
/** Counts the box. Real ballots may be spoiled (seeded per round); forgers' ballots are flawless, so uncaught fakes count
 *  as valid; caught fakes are invalid ('forged'); ballots for an arrested / disqualified candidate are invalid. */
export const countBallots = (
  e: Election,
  votes: Record<string, string>,
  fake: Record<string, number> = {},
  caughtFake: Record<string, number> = {},
  out: (id: string) => boolean = () => false,
  voters: VoterBreakdown = {}
): { valid: Record<string, number>; count: BallotCount } => {
  // independent seeded streams per candidate/purpose, so a later arrest never reshuffles who spoiled what
  const species = e.electorate.flatMap((v) => Array(Math.max(1, Math.round(v.weight / 10))).fill(v.species) as string[]);
  const valid: Record<string, number> = {};
  const breakdown: VoterBreakdown = {};
  const invalidBallots: InvalidBallot[] = [];
  let real = 0;
  for (const c of e.candidates) {
    const rs = rng(hashStr(`spoil:${e.round}:${c.id}`));
    const rn = rng(hashStr(`note:${e.round}:${c.id}`));
    const rf = rng(hashStr(`forged:${e.round}:${c.id}`));
    const rd = rng(hashStr(`dq:${e.round}:${c.id}`));
    const rx = rng(hashStr(`fake:${e.round}:${c.id}`));
    const rp = rng(hashStr(`pad:${e.round}:${c.id}`));
    const pick = (r: () => number) => species[Math.floor(r() * species.length)] ?? 'cat';
    const n = Math.max(0, Math.floor(Number(votes[c.id] ?? 0)));
    real += n;
    // who cast each real ballot (species); unknown voters (old data) are drawn from the district
    const cast: string[] = [];
    const vc = voters[c.id] ?? {};
    for (const sp of Object.keys(vc).sort()) for (let i = 0; i < (vc[sp] ?? 0); i++) cast.push(sp);
    while (cast.length < n) cast.push(pick(rp));
    cast.length = n;
    const kept: string[] = [];
    for (const sp of cast) {
      // the player's own ballot is never spoiled (you filled it in properly, we checked)
      if (sp !== YOU && rs() < SPOIL_RATE) invalidBallots.push({ cid: c.id, reason: 'spoiled', species: sp, note: Math.floor(rn() * 1e6) });
      else kept.push(sp);
    }
    const forged = Math.max(0, caughtFake[c.id] ?? 0);
    for (let i = 0; i < forged; i++) invalidBallots.push({ cid: c.id, reason: 'forged', species: pick(rf), note: Math.floor(rf() * 1e6) });
    // uncaught fakes are flawless copies: they look like any district voter's ballot
    for (let i = 0; i < Math.max(0, fake[c.id] ?? 0); i++) kept.push(pick(rx));
    if (out(c.id)) {
      for (const sp of kept) invalidBallots.push({ cid: c.id, reason: 'disqualified', species: sp, note: Math.floor(rd() * 1e6) });
      valid[c.id] = 0;
      breakdown[c.id] = {};
    } else {
      valid[c.id] = kept.length;
      const b: Record<string, number> = {};
      for (const sp of kept) b[sp] = (b[sp] ?? 0) + 1;
      breakdown[c.id] = b;
    }
  }
  const v = Object.values(valid).reduce((a, b) => a + b, 0);
  const inBox = v + invalidBallots.length;
  const ru = rng(hashStr('unreturned:' + e.round));
  let unreturned = 0;
  for (let i = 0; i < real; i++) if (ru() < UNRETURNED_RATE) unreturned++;
  // forgers also forged the sign-out sheet, so the books always balance (that's the joke)
  return { valid, count: { issued: inBox + unreturned, inBox, valid: v, invalid: invalidBallots.length, unreturned, invalidBallots, breakdown } };
};

export const tally = (
  e: Election,
  votes: Record<string, string>,
  pushes: Record<string, string>,
  fake: Record<string, number> = {},
  arrests: Arrest[] = [],
  caughtFake: Record<string, number> = {},
  voters: VoterBreakdown = {}
): ElectionResult => {
  const caught = new Set(arrests.map((a) => a.cid));
  const out = (id: string) => caught.has(id) || !!e.candidates.find((c) => c.id === id)?.disqualified; // arrested cheaters lose the seat
  const { valid, count } = countBallots(e, votes, fake, caughtFake, out, voters);
  const v = (id: string) => valid[id] ?? 0;
  const total = count.valid;
  const rows: CandidateResult[] = e.candidates.map((c) => {
    const ranked = [...c.policies].sort((a, b) => Number(pushes[`${c.id}:${b}`] ?? 0) - Number(pushes[`${c.id}:${a}`] ?? 0));
    const topPolicies = ranked.slice(0, PLATFORM_SIZE);
    const ap = topPolicies.reduce((a, id) => a + appeal(id, e.electorate), 0) / topPolicies.length;
    const voteShare = total ? v(c.id) / total : 1 / e.candidates.length;
    const underdog = UNDERDOG_BONUS[SPECIES_BY_ID[c.species]?.tier ?? 'small'] ?? 0;
    const penalty = RECORD_PENALTY * c.record;
    const support = out(c.id) ? -1 : 0.6 * voteShare + 0.4 * ((ap + 1) / 2) + underdog - penalty; // appeal normalized to 0..1
    return { id: c.id, votes: v(c.id), voteShare, appeal: ap, underdog, support, topPolicies };
  });
  const sorted = [...rows].sort((a, b) => b.support - a.support || b.appeal - a.appeal || a.id.localeCompare(b.id));
  return { round: e.round, winner: sorted[0]!.id, totalVotes: total, candidates: rows, arrests, count };
};

/** Simulated voters for a round: ALL species turn out (district residents by electorate weight, plus 1–3
 *  out-of-district voters of every species, scaled by tier turnout). Each picks the candidate whose platform is
 *  best for its own species (weighted by its tier's self-interest), + a soft spot for its own kind, + noise.
 *  Arrested / disqualified candidates get nothing. Seeded per round. Returns ballots per candidate per species. */
export const simulateVoters = (e: Election): VoterBreakdown => {
  const r = rng(hashStr('npc:' + e.round));
  const cands = e.candidates.filter((c) => !c.disqualified);
  const out: VoterBreakdown = {};
  if (!cands.length) return out;
  for (const sp of ACTIVE_SPECIES) {
    const tier = sp.tier;
    const resident = e.electorate.find((v) => v.species === sp.id)?.weight ?? 0;
    const visitors = 1 + Math.floor(r() * 3);
    const n = Math.max(1, Math.round((visitors + (resident / 100) * RESIDENT_VOTERS) * (0.5 + 0.5 * (TIER_TURNOUT[tier] ?? 0.7))));
    const selfish = TIER_SELF_INTEREST[tier] ?? 1;
    for (let i = 0; i < n; i++) {
      let best = cands[0]!;
      let bestScore = -Infinity;
      for (const c of cands) {
        const score = selfish * c.policies.reduce((a, p) => a + (POLICY_BY_ID[p]?.effects[sp.id] ?? 0), 0) + (c.species === sp.id ? SELF_KIND_BONUS : 0) + r() * VOTER_NOISE;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      const b = (out[best.id] ??= {});
      b[sp.id] = (b[sp.id] ?? 0) + 1;
    }
  }
  return out;
};
/** Total ballots per candidate from a breakdown. */
export const voterTotals = (v: VoterBreakdown): Record<string, number> =>
  Object.fromEntries(Object.entries(v).map(([cid, b]) => [cid, Object.values(b).reduce((a, x) => a + x, 0)]));
