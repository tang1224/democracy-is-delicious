import type { Arrest, Election, ElectionResult, Nomination } from './engine';
import type { Lang, NameRef, PartyRef } from './content';

export type UserData = {
  party: PartyRef;
  lang?: Lang;
  streak: number;
  lastVoted?: string; // UTC day of last vote (streak = consecutive days)
  round?: number; // the player's current round # (rounds are per player, untimed)
  kingmaker: number;
  points: number;
  nicknames: Record<string, NameRef>; // key = politician id (pid), so nicknames follow recurring politicians
  onboarded?: boolean; // dismissed the first-play 3-step hint (Redis backup if WebView localStorage does not persist)
};
export type Ballot = { candidate: string; policies: string[]; poll: number };
export type HallEntry = { round: string; number: number; at?: number; species: string; name: NameRef; party: PartyRef; law: string; support: number; pid: string; record: number };
export type RecountBallot = { no: number; candidate: string; note: number; forged: boolean };
export type RecountReport = { round: string; recountNo: number; chance: number; sample: RecountBallot[]; found: Arrest | null; overturned: boolean; winner: string };
export type PartyStanding = { user: string; party: PartyRef; points: number };
export type NominationView = { key: string; nom: Nomination; seconds: number; position: number }; // key = nomination id `<user>#<k>`
export type ClosedRound = { election: Election; result: ElectionResult; myBallot: Ballot | null; myRecount: RecountReport | null; recounts: number };

export type StateResponse = {
  type: 'state';
  username: string;
  current: string; // my current round id
  election: Election; // my current round
  ballot: Ballot | null; // my vote in it (voting closes the round)
  closed: ClosedRound | null; // my current round once voted: results, ceremony, recount; then "Next round"
  previous: ClosedRound | null; // my previous round (banner + law)
  records: Record<string, number>; // pid -> arrests in my world, for criminal-record badges
  hall: HallEntry[]; // my world's winners
  speciesWins: { species: string; wins: number }[]; // shared: most-elected species across all players
  parties: PartyStanding[];
  customPolicies: { id: string; text: string }[]; // my own policies (web version), up to 9
  nominations: NominationView[]; // community pool, most seconded first
  myNominations: Nomination[]; // persistent roster (until withdrawn)
  rosterBanned: string[]; // nomination ids banned in this round (arrest)
  rosterBlocked: boolean; // roster is non-empty but all are banned, so none run this round
  mySecond: string | null;
  user: UserData;
};
export type VoteRequest = { candidate: string; policies: string[] };
export type NominateRequest = { species: string; name: NameRef };
export type ErrorResponse = { status: 'error'; message: string };
