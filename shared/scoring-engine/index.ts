export type Side = 0 | 1;
export type Extra = 'wide' | 'no-ball' | 'bye' | 'leg-bye';
export type Dismissal = 'bowled' | 'caught' | 'lbw' | 'run-out' | 'stumped' | 'hit-wicket';
export type Team = { id: string; name: string; players: string[]; roles?:import('../cricket/order.ts').Roles; captain?:string; keeper?:string };
export type MatchConfig = {
  id: string;
  teams: [Team, Team];
  overs: number;
  playersPerSide: number;
  battingFirst: Side;
  ground: string;
  createdAt: string;
  initialTarget?: number;
  /** Local-only: record our first innings then enter the opposition total. */
  battingOnly?: true;
  lockedXI?:true;
};
export type Command =
  | { type: 'start'; striker: string; nonStriker: string; bowler: string }
  | { type: 'delivery'; runs: number; extra?: Extra; dismissal?: Dismissal; outBatter?: 'striker' | 'nonStriker'; dismissedBatter?: string; crossed?: boolean }
  | { type: 'new-batter'; name: string }
  | { type: 'new-bowler'; name: string }
  | { type: 'retire-batter'; outBatter: 'striker' | 'nonStriker'; name: string }
  | { type: 'change-bowler'; name: string }
  | { type: 'swap' }
  | { type: 'record-opponent'; runs: number };
export type Event = Command & { id: string; at: string };
export type Batter = { name: string; runs: number; balls: number; fours: number; sixes: number; dismissal?: Dismissal; retiredHurt?: true };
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
export type ScoreState = { phase: 'setup' | 'scoring' | 'innings-break' | 'completed'; innings: Innings[]; result?: string; target?: number; opponentTotal?: number; batting: Side };
export type Match = { config: MatchConfig; events: Event[] };

export const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;
export const runRate = (runs: number, balls: number) => balls ? (runs * 6 / balls).toFixed(2) : '0.00';

export type PendingSelectionKind = 'batter' | 'bowler' | 'batter-and-bowler' | null;
/** Authoritative state-driven selection prompt derived from the current scoring state. */
export function pendingSelection(state: ScoreState): PendingSelectionKind {
  if (state.phase !== 'scoring') return null;
  const i = state.innings.at(-1);
  if (!i || i.ended) return null;
  const needBatter = !!i.vacancy;
  const needBowler = !i.bowler;
  if (needBatter && needBowler) return 'batter-and-bowler';
  if (needBatter) return 'batter';
  if (needBowler) return 'bowler';
  return null;
}

/** Returns batters eligible to come to the crease, keeping retired-hurt batters clearly flagged. */
export function eligibleIncomingBatters(i: Innings, squadPlayers: readonly string[]): { name: string; returning: boolean; runs?: number; balls?: number }[] {
  const active = new Set([i.striker, i.nonStriker].filter((x): x is string => !!x).map(n => n.toLocaleLowerCase()));
  const seen = new Set<string>();
  const out: { name: string; returning: boolean; runs?: number; balls?: number }[] = [];
  // Retired-hurt players eligible to return come first.
  for (const b of i.batters) {
    const key = b.name.toLocaleLowerCase();
    if (b.retiredHurt && !b.dismissal && !active.has(key) && !seen.has(key)) {
      seen.add(key);
      out.push({ name: b.name, returning: true, runs: b.runs, balls: b.balls });
    }
  }
  const batted = new Set(i.batters.map(b => b.name.toLocaleLowerCase()));
  for (const name of squadPlayers) {
    const clean = name.trim();
    const key = clean.toLocaleLowerCase();
    if (!clean || batted.has(key) || active.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({ name: clean, returning: false });
  }
  return out;
}
const nameOf = (n: string) => n.trim();
const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const assert: (condition: unknown, message: string) => asserts condition = (condition, message) => { if (!condition) throw new Error(message); };
export function validateConfig(c: MatchConfig) {
  assert(c.teams[0].name.trim() && c.teams[1].name.trim(), 'Enter both team names.');
  assert(!same(c.teams[0].name.trim(), c.teams[1].name.trim()), 'Teams must have different names.');
  assert(Number.isInteger(c.overs) && c.overs >= 1 && c.overs <= 100, 'Overs must be between 1 and 100.');
  assert(Number.isInteger(c.playersPerSide) && c.playersPerSide >= 2 && c.playersPerSide <= 30, 'Players per side must be between 2 and 30.');
  if(c.lockedXI)assert(c.playersPerSide===11&&c.teams.every(team=>team.players.length===11&&new Set(team.players.map(x=>x.trim().toLowerCase())).size===11),'Choose 11 different players per team.');
  assert(c.battingFirst === 0 || c.battingFirst === 1, 'Choose the batting team.');
  assert(!c.battingOnly || c.initialTarget === undefined, 'Choose one innings workflow.');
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
// Match objects and event arrays are immutable. Cache completed history for Home, Profile
// and the active board, and apply only the next event when appending.
const cache = new WeakMap<Event[], {config:MatchConfig; state:ScoreState}>();
function copyState(state:ScoreState):ScoreState {
  return {...state, innings:state.innings.map((i,n)=>n!==state.innings.length-1||state.phase!=='scoring'?i:({...i,extras:{...i.extras},
    batters:i.batters.map(b=>({...b})),bowlers:i.bowlers.map(b=>({...b})),
    deliveries:[...i.deliveries],history:[...i.history]}))};
}
export function derive(match: Match): ScoreState {
  const cached=cache.get(match.events);
  if(cached?.config===match.config)return cached.state;
  const state=replay(match.config,match.events);
  cache.set(match.events,{config:match.config,state});
  return state;
}
function replay(c:MatchConfig, events:Event[], previous?:ScoreState):ScoreState {
  validateConfig(c);
  const chaseOnly = c.initialTarget !== undefined;
  const s: ScoreState = previous?copyState(previous):{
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
  for (const ev of events) {
    if(ev.type==='record-opponent'){
      assert(c.battingOnly&&s.phase==='innings-break'&&s.innings.length===1,'Record the opponent total after your batting innings.');
      assert(Number.isInteger(ev.runs)&&ev.runs>=0&&ev.runs<=2000,'Enter the opponent’s final total (0–2000).');
      const first=s.innings[0];s.opponentTotal=ev.runs;s.phase='completed';
      s.result=ev.runs===first.runs?'Match tied':ev.runs<first.runs
        ? `${c.teams[first.batting].name} won by ${first.runs-ev.runs} run(s)`
        : `${c.teams[1-first.batting].name} won the chase`;
      continue;
    }
    if(c.lockedXI){
      const check=(side:number,n:string)=>assert(c.teams[side].players.some(p=>same(nameOf(n),p)),'Choose a player from the playing XI.');
      if(ev.type==='start'){check(s.batting,ev.striker);check(s.batting,ev.nonStriker);check(1-s.batting,ev.bowler)}
      if(ev.type==='new-batter'||ev.type==='retire-batter')check(s.batting,ev.name);
      if(ev.type==='new-bowler'||ev.type==='change-bowler')check(1-s.batting,ev.name);
    }
    if (ev.type === 'start') {
      assert(s.phase === 'setup' || (s.phase === 'innings-break'&&!c.battingOnly), 'Innings cannot be started now.');
      const [a,b,d] = [ev.striker,ev.nonStriker,ev.bowler].map(nameOf);
      assert(a && b && d && !same(a,b), 'Enter two different batters and a bowler.');
      s.innings.push(inningsState(s.batting,a,b,d)); s.phase = 'scoring'; continue;
    }
    assert(s.phase === 'scoring', 'Scoring is not active.');
    const i = s.innings.at(-1)!;
    if (ev.type === 'swap') { assert(i.striker && i.nonStriker, 'Select the next batter first.'); swap(i); continue; }
    if (ev.type === 'new-batter') {
      const n = nameOf(ev.name);
      assert(i.vacancy && n, 'Choose a valid batter.');
      const existing = i.batters.find(b => same(b.name, n));
      if (existing) {
        const atCrease = (i.striker && same(i.striker, n)) || (i.nonStriker && same(i.nonStriker, n));
        assert(existing.retiredHurt && !existing.dismissal && !atCrease, 'Choose a new batter who has not batted.');
        delete existing.retiredHurt;
        i[i.vacancy] = existing.name;
      } else {
        i[i.vacancy] = n;
        i.batters.push(batter(n));
      }
      i.vacancy = undefined;
      continue;
    }
    if (ev.type === 'new-bowler') {
      const n = nameOf(ev.name);
      assert(!i.bowler && n && (!i.lastBowler || !same(i.lastBowler,n)), 'Choose a different bowler for the next over.');
      const existing = i.bowlers.find(b => same(b.name,n));
      i.bowler = existing?.name ?? n;
      if (!existing) i.bowlers.push(bowler(n));
      continue;
    }
    if (ev.type === 'retire-batter') {
      assert(!i.vacancy && i.striker && i.nonStriker, 'Select both active batters first.');
      const n = nameOf(ev.name);
      const outName = i[ev.outBatter];
      assert(outName && n && !same(outName, n), 'Choose a different batter.');
      const outRecord = i.batters.find(b => same(b.name, outName));
      const incoming = i.batters.find(b => same(b.name, n));
      if (incoming) {
        const atCrease = (i.striker && same(i.striker, n)) || (i.nonStriker && same(i.nonStriker, n));
        assert(incoming.retiredHurt && !incoming.dismissal && !atCrease, 'Choose a new batter who has not batted.');
        delete incoming.retiredHurt;
        if (outRecord) outRecord.retiredHurt = true;
        i[ev.outBatter] = incoming.name;
      } else {
        if (outRecord) outRecord.retiredHurt = true;
        i[ev.outBatter] = n;
        i.batters.push(batter(n));
      }
      continue;
    }
    if (ev.type === 'change-bowler') {
      assert(i.bowler, 'Use new-bowler between overs.');
      const n = nameOf(ev.name);
      assert(n && !same(i.bowler, n), 'Choose a different bowler to continue the over.');
      assert(!i.lastBowler || !same(i.lastBowler, n), 'The previous over bowler cannot bowl consecutive overs.');
      const existing = i.bowlers.find(b => same(b.name,n));
      i.bowler = existing?.name ?? n;
      if (!existing) i.bowlers.push(bowler(n));
      continue;
    }
    assert(ev.type === 'delivery' && i.striker && i.nonStriker && i.bowler && !i.vacancy, 'Select batters and a bowler before scoring.');
    assert(Number.isInteger(ev.runs) && ev.runs >= 0 && ev.runs <= 7, 'Invalid runs.');
    const isRunOut = ev.dismissal === 'run-out';
    const explicitRunOut=isRunOut&&ev.dismissedBatter!==undefined;
    assert(!ev.dismissedBatter||isRunOut,'Choose a dismissed batter only for a run-out.');
    assert(!ev.crossed||explicitRunOut,'Specify the run-out batter before crossing.');
    if(explicitRunOut){
      assert(same(ev.dismissedBatter!,i.striker)||same(ev.dismissedBatter!,i.nonStriker),'Select one of the two active batters.');
      // Once the winning run is complete the match has ended.
      const total=ev.runs+(ev.extra==='wide'||ev.extra==='no-ball'?1:0);
      assert(s.target===undefined||i.runs+total<s.target,'Winning runs are complete. Record them without a wicket.');
    }
    assert(
      !ev.dismissal || (isRunOut ? (explicitRunOut||!ev.extra) && ev.runs >= 0 && ev.runs <= 6 : !ev.extra && ev.runs === 0),
      isRunOut ? 'Run-out supports 0 to 6 completed runs.' : 'This version records zero-run wickets only.'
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
      if (ev.runs === 4 && !explicitRunOut) bat.fours++;
      if (ev.runs === 6 && !explicitRunOut) bat.sixes++;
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
        if(explicitRunOut&&ev.crossed)swap(i);
        // New commands identify the actual player (before rotation). Retain the old
        // end-based semantics for historical events already saved on devices/server.
        const end = explicitRunOut
          ? (same(i.striker!,ev.dismissedBatter!)?'striker':'nonStriker')
          : ev.outBatter === 'nonStriker' ? 'nonStriker' : 'striker';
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
      ? (isRunOut && total > 0 ? `${total}${ev.extra?labels[ev.extra]:''}+W` : 'W')
      : ev.extra === 'wide'
        ? (ev.runs === 0 ? 'Wd' : `${ev.runs}Wd`)
        : ev.extra === 'no-ball'
          ? (ev.runs === 0 ? 'Nb' : `${ev.runs}Nb`)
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
// Only the backend may supply a persisted state from the same versioned row.
export function append(match: Match, command: Command, id: string, at: string, persisted?: ScoreState): Match {
  if (match.events.some(e => e.id === id)) return match;
  const candidate: Match = { ...match, events: [...match.events, {...command,id,at}] };
  const state=replay(match.config,[candidate.events.at(-1)!],persisted ?? derive(match));
  cache.set(candidate.events,{config:match.config,state});return candidate;
}
// Local prototype undo: replays the remaining commands. Production will use audited reversals.
export function undo(match: Match): Match { return { ...match, events: match.events.slice(0,-1) }; }

/** Recorded totals only. Missing opponent wickets/overs are not fabricated. */
export function recordedTotal(state:ScoreState,config:MatchConfig,side:Side):number|undefined {
  const i=state.innings.find(x=>x.batting===side);
  if(i)return i.runs;
  if(side!==config.battingFirst){
    if(config.initialTarget!==undefined)return config.initialTarget-1;
    if(config.battingOnly)return state.opponentTotal;
  }
  return undefined;
}
export function winnerSide(state:ScoreState,config:MatchConfig):Side|null {
  if(state.phase!=='completed')return null;
  const a=recordedTotal(state,config,0),b=recordedTotal(state,config,1);
  return a===undefined||b===undefined||a===b?null:a>b?0:1;
}
