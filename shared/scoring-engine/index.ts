export type Side = 0 | 1;
export type Extra = 'wide' | 'no-ball' | 'bye' | 'leg-bye';
export type Dismissal = 'bowled' | 'caught' | 'lbw' | 'run-out' | 'stumped' | 'hit-wicket';
export type Team = { id: string; name: string; players: string[] };
export type MatchConfig = {
  id: string;
  teams: [Team, Team];
  overs: number;
  playersPerSide: number;
  battingFirst: Side;
  ground: string;
  createdAt: string;
  initialTarget?: number;
};
export type Command =
  | { type: 'start'; striker: string; nonStriker: string; bowler: string }
  | { type: 'delivery'; runs: number; extra?: Extra; dismissal?: Dismissal; outBatter?: 'striker' | 'nonStriker' }
  | { type: 'new-batter'; name: string }
  | { type: 'new-bowler'; name: string }
  | { type: 'swap' };
export type Event = Command & { id: string; at: string };
export type Batter = { name: string; runs: number; balls: number; fours: number; sixes: number; dismissal?: Dismissal };
export type Bowler = { name: string; balls: number; runs: number; wickets: number };
// A derived, read-only delivery record. No event IDs, account IDs or tokens are exposed.
export type DeliveryRecord = {
  number: number; over: number; ball: number; legal: boolean; label: string;
  batter: string; nonStriker: string; bowler: string; runs: number; batRuns: number;
  extra?: Extra; dismissal?: Dismissal; outBatterName?: string;
  totalAfter: number; wicketsAfter: number; ballsAfter: number;
};
export type Innings = {
  batting: Side; runs: number; wickets: number; balls: number; extras: Record<Extra, number>;
  batters: Batter[]; bowlers: Bowler[]; striker: string | null; nonStriker: string | null;
  bowler: string | null; lastBowler: string | null; deliveries: string[]; history: DeliveryRecord[];
  ended: boolean; vacancy?: 'striker' | 'nonStriker';
};
export type ScoreState = { phase: 'setup' | 'scoring' | 'innings-break' | 'completed'; innings: Innings[]; result?: string; target?: number; batting: Side };
export type Match = { config: MatchConfig; events: Event[] };

export const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
export const runRate = (runs: number, balls: number) => balls ? (runs * 6 / balls).toFixed(2) : '0.00';
const nameOf = (n: string) => n.trim();
const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const assert: (condition: unknown, message: string) => asserts condition = (condition, message) => { if (!condition) throw new Error(message); };
export function validateConfig(c: MatchConfig) {
  assert(c.teams[0].name.trim() && c.teams[1].name.trim(), 'Enter both team names.');
  assert(!same(c.teams[0].name.trim(), c.teams[1].name.trim()), 'Teams must have different names.');
  assert(Number.isInteger(c.overs) && c.overs >= 1 && c.overs <= 100, 'Overs must be between 1 and 100.');
  assert(Number.isInteger(c.playersPerSide) && c.playersPerSide >= 2 && c.playersPerSide <= 30, 'Players per side must be between 2 and 30.');
  assert(c.battingFirst === 0 || c.battingFirst === 1, 'Choose the batting team.');
  assert(
    c.initialTarget === undefined || (Number.isInteger(c.initialTarget) && c.initialTarget >= 1 && c.initialTarget <= 2000),
    'Target must be a whole number between 1 and 2000.'
  );
}
const batter = (name: string): Batter => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0 });
const bowler = (name: string): Bowler => ({ name, balls: 0, runs: 0, wickets: 0 });
const swap = (i: Innings) => {
  [i.striker, i.nonStriker] = [i.nonStriker, i.striker];
  if (i.vacancy) i.vacancy = i.vacancy === 'striker' ? 'nonStriker' : 'striker';
};
const inningsState = (batting: Side, a: string, b: string, c: string): Innings => ({
  batting, runs: 0, wickets: 0, balls: 0, extras: {wide:0,'no-ball':0,bye:0,'leg-bye':0},
  batters: [batter(a), batter(b)], bowlers: [bowler(c)], striker: a, nonStriker: b, bowler: c, lastBowler: null,
  deliveries: [], history: [], ended: false
});
export function derive(match: Match): ScoreState {
  const c = match.config;
  validateConfig(c);
  const chaseOnly = c.initialTarget !== undefined;
  const s: ScoreState = {
    phase: 'setup',
    innings: [],
    batting: c.battingFirst,
    ...(chaseOnly ? { target: c.initialTarget } : {})
  };
  const finish = (i: Innings) => {
    i.ended = true;
    if (chaseOnly) {
      s.phase = 'completed';
      const target = c.initialTarget!;
      const oppName = c.teams[1 - i.batting].name;
      if (i.runs >= target) s.result = `${c.teams[i.batting].name} won by ${c.playersPerSide - 1 - i.wickets} wicket(s)`;
      else if (i.runs === target - 1) s.result = 'Match tied';
      else s.result = `${oppName} won by ${target - 1 - i.runs} run(s)`;
      return;
    }
    if (s.innings.length === 1) {
      s.target = i.runs + 1; s.phase = 'innings-break'; s.batting = (1 - i.batting) as Side;
    } else {
      s.phase = 'completed';
      const first = s.innings[0];
      if (i.runs > first.runs) s.result = `${c.teams[i.batting].name} won by ${c.playersPerSide - 1 - i.wickets} wicket(s)`;
      else if (i.runs === first.runs) s.result = 'Match tied';
      else s.result = `${c.teams[first.batting].name} won by ${first.runs - i.runs} run(s)`;
    }
  };
  for (const ev of match.events) {
    if (ev.type === 'start') {
      assert(s.phase === 'setup' || s.phase === 'innings-break', 'Innings cannot be started now.');
      const [a,b,d] = [ev.striker,ev.nonStriker,ev.bowler].map(nameOf);
      assert(a && b && d && !same(a,b), 'Enter two different batters and a bowler.');
      s.innings.push(inningsState(s.batting,a,b,d)); s.phase = 'scoring'; continue;
    }
    assert(s.phase === 'scoring', 'Scoring is not active.');
    const i = s.innings.at(-1)!;
    if (ev.type === 'swap') { assert(i.striker && i.nonStriker, 'Select the next batter first.'); swap(i); continue; }
    if (ev.type === 'new-batter') {
      const n = nameOf(ev.name);
      assert(i.vacancy && n && !i.batters.some(b => same(b.name,n)), 'Choose a new batter who has not batted.');
      i[i.vacancy] = n; i.vacancy = undefined; i.batters.push(batter(n)); continue;
    }
    if (ev.type === 'new-bowler') {
      const n = nameOf(ev.name);
      assert(!i.bowler && n && (!i.lastBowler || !same(i.lastBowler,n)), 'Choose a different bowler for the next over.');
      const existing = i.bowlers.find(b => same(b.name,n));
      i.bowler = existing?.name ?? n;
      if (!existing) i.bowlers.push(bowler(n));
      continue;
    }
    assert(ev.type === 'delivery' && i.striker && i.nonStriker && i.bowler && !i.vacancy, 'Select batters and a bowler before scoring.');
    assert(Number.isInteger(ev.runs) && ev.runs >= 0 && ev.runs <= 7, 'Invalid runs.');
    const isRunOut = ev.dismissal === 'run-out';
    assert(
      !ev.dismissal || (isRunOut ? !ev.extra && ev.runs >= 0 && ev.runs <= 6 : !ev.extra && ev.runs === 0),
      isRunOut ? 'Run-out supports 0 to 6 completed runs on a legal ball.' : 'This version records zero-run wickets only.'
    );
    assert(!ev.extra || ev.extra !== 'wide' || ev.runs <= 6, 'Invalid wide runs.');
    const bat = i.batters.find(b => b.name === i.striker)!;
    const bw = i.bowlers.find(b => b.name === i.bowler)!;
    const before = i.balls;
    const receiver = i.striker, partner = i.nonStriker, deliveryBowler = i.bowler;
    const legal = ev.extra !== 'wide' && ev.extra !== 'no-ball';
    const penalty = legal ? 0 : 1;
    const total = ev.runs + penalty;
    i.runs += total;
    if (legal) { i.balls++; bw.balls++; }
    if (ev.extra !== 'wide') bat.balls++;
    if (!ev.extra || ev.extra === 'no-ball') {
      bat.runs += ev.runs;
      if (ev.runs === 4) bat.fours++;
      if (ev.runs === 6) bat.sixes++;
      bw.runs += total;
      if (ev.extra) i.extras[ev.extra] += penalty;
    } else {
      i.extras[ev.extra] += total;
      if (ev.extra === 'wide') bw.runs += total;
    }
    let outBatterName: string | undefined;
    if (ev.dismissal) {
      if (isRunOut) {
        // Rotate strike on odd completed runs before recording which end is run out.
        if (ev.runs % 2) swap(i);
        const end = ev.outBatter === 'nonStriker' ? 'nonStriker' : 'striker';
        outBatterName = i[end]!;
        const dismissed = i.batters.find(b => b.name === outBatterName)!;
        dismissed.dismissal = 'run-out';
        i.wickets++;
        i[end] = null;
        i.vacancy = end;
      } else {
        outBatterName = bat.name;
        bat.dismissal = ev.dismissal;
        i.wickets++;
        bw.wickets++;
        i.striker = null;
        i.vacancy = 'striker';
      }
    } else if (ev.runs % 2) {
      swap(i);
    }
    const labels: Record<Extra,string> = {wide:'Wd','no-ball':'Nb',bye:'B','leg-bye':'Lb'};
    const label = ev.dismissal
      ? (isRunOut && ev.runs > 0 ? `${ev.runs}+W` : 'W')
      : ev.extra ? (total + labels[ev.extra]) : String(ev.runs);
    i.deliveries.push(label);
    i.history.push({
      number: i.history.length + 1, over: Math.floor(before / 6) + 1, ball: before % 6 + 1, legal, label,
      batter: receiver, nonStriker: partner, bowler: deliveryBowler, runs: total,
      batRuns: !ev.extra || ev.extra === 'no-ball' ? ev.runs : 0,
      ...(ev.extra ? {extra:ev.extra} : {}), ...(ev.dismissal ? {dismissal:ev.dismissal} : {}),
      ...(outBatterName ? {outBatterName} : {}),
      totalAfter:i.runs, wicketsAfter:i.wickets, ballsAfter:i.balls
    });
    if (i.wickets >= c.playersPerSide - 1 || i.balls >= c.overs * 6 || (s.target !== undefined && i.runs >= s.target)) { finish(i); continue; }
    if (legal && i.balls % 6 === 0) { swap(i); i.lastBowler = i.bowler; i.bowler = null; }
  }
  return s;
}
export function append(match: Match, command: Command, id: string, at: string): Match {
  if (match.events.some(e => e.id === id)) return match;
  const candidate: Match = { ...match, events: [...match.events, {...command,id,at}] };
  derive(candidate); return candidate;
}
// Local prototype undo: replays the remaining commands. Production will use audited reversals.
export function undo(match: Match): Match { return { ...match, events: match.events.slice(0,-1) }; }
