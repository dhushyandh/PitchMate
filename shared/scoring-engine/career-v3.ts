import type { Performance } from '../cricket/types.ts';
import { oversText } from './index.ts';

export type CareerSourceFilter = 'overall' | 'local' | 'verified';

export type TaggedPerformance = Performance & {
  source: 'local' | 'verified';
  overs?: number;
  notOut?: boolean;
  won?: boolean;
};

export type CareerFilter = {
  source?: CareerSourceFilter;
  team?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string;   // YYYY-MM-DD
  formatOvers?: 'all' | 'short' | 'medium' | 'long';
};

export type CareerSummaryV3 = {
  matches: number;
  innings: number;
  wins: number;
  runs: number;
  balls: number;
  highScore: number;
  notOuts: number;
  battingAvg: number | null;
  strikeRate: number | null;
  fours: number;
  sixes: number;
  boundaryRuns: number;
  boundaryPct: number | null;
  wickets: number;
  bowledBalls: number;
  conceded: number;
  bowlingAvg: number | null;
  economy: number | null;
  bowlingSR: number | null;
  bestBowling: string | null;
  recent: TaggedPerformance[];
  runProgression: { label: string; runs: number; cumulative: number }[];
  wicketProgression: { label: string; wickets: number; cumulative: number }[];
  economyTrend: { label: string; economy: number }[];
};

/**
 * Deduplicate matches across local backups and verified cloud records.
 * Verified cloud records always take precedence when the same matchId exists in both.
 */
export function deduplicatePerformances(
  local: readonly Performance[],
  verified: readonly Performance[]
): TaggedPerformance[] {
  const byMatch = new Map<string, TaggedPerformance>();
  for (const p of local) {
    byMatch.set(p.matchId, { ...p, source: 'local' });
  }
  for (const p of verified) {
    // Verified record overrides any local duplicate of the exact same matchId.
    byMatch.set(p.matchId, { ...p, source: 'verified' });
  }
  return [...byMatch.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export function filterPerformances(
  items: readonly TaggedPerformance[],
  filter: CareerFilter = {}
): TaggedPerformance[] {
  return items.filter((p) => {
    if (filter.source && filter.source !== 'overall' && p.source !== filter.source) return false;
    if (filter.team && p.team.toLowerCase() !== filter.team.toLowerCase()) return false;
    if (filter.dateFrom && p.date && p.date.slice(0, 10) < filter.dateFrom) return false;
    if (filter.dateTo && p.date && p.date.slice(0, 10) > filter.dateTo) return false;
    if (filter.formatOvers && filter.formatOvers !== 'all' && p.overs !== undefined) {
      if (filter.formatOvers === 'short' && p.overs > 10) return false;
      if (filter.formatOvers === 'medium' && (p.overs <= 10 || p.overs > 20)) return false;
      if (filter.formatOvers === 'long' && p.overs <= 20) return false;
    }
    return true;
  });
}

/**
 * Computes full career metrics and chart series strictly from real performances.
 * Returns null instead of misleading Infinity / NaN / 0.00 when denominators are zero.
 */
export function summarizeCareerV3(items: readonly TaggedPerformance[]): CareerSummaryV3 {
  let wins = 0;
  let innings = 0;
  let notOuts = 0;
  let runs = 0;
  let balls = 0;
  let highScore = 0;
  let fours = 0;
  let sixes = 0;
  let wickets = 0;
  let bowledBalls = 0;
  let conceded = 0;
  let bestW = -1;
  let bestR = Number.POSITIVE_INFINITY;

  for (const p of items) {
    if (p.won) wins++;
    if (p.batted) {
      innings++;
      if (p.notOut) notOuts++;
      runs += p.runs;
      balls += p.balls;
      fours += p.fours;
      sixes += p.sixes;
      if (p.runs > highScore) highScore = p.runs;
    }
    if (p.bowled) {
      wickets += p.wickets;
      bowledBalls += p.bowledBalls;
      conceded += p.conceded;
      if (p.wickets > bestW || (p.wickets === bestW && p.conceded < bestR)) {
        bestW = p.wickets;
        bestR = p.conceded;
      }
    }
  }

  const dismissals = Math.max(0, innings - notOuts);
  const boundaryRuns = fours * 4 + sixes * 6;

  // Build chronological series for charts (oldest -> newest)
  const chrono = [...items].reverse();
  let cumRuns = 0;
  let cumWkts = 0;
  const runProgression: CareerSummaryV3['runProgression'] = [];
  const wicketProgression: CareerSummaryV3['wicketProgression'] = [];
  const economyTrend: CareerSummaryV3['economyTrend'] = [];

  for (let i = 0; i < chrono.length; i++) {
    const p = chrono[i];
    const label = p.opponent ? p.opponent.slice(0, 6) : `M${i + 1}`;
    if (p.batted) {
      cumRuns += p.runs;
      runProgression.push({ label, runs: p.runs, cumulative: cumRuns });
    }
    if (p.bowled) {
      cumWkts += p.wickets;
      wicketProgression.push({ label, wickets: p.wickets, cumulative: cumWkts });
      if (p.bowledBalls > 0) {
        economyTrend.push({ label, economy: Number(((p.conceded * 6) / p.bowledBalls).toFixed(2)) });
      }
    }
  }

  return {
    matches: items.length,
    innings,
    wins,
    runs,
    balls,
    highScore,
    notOuts,
    battingAvg: dismissals > 0 ? Number((runs / dismissals).toFixed(2)) : null,
    strikeRate: balls > 0 ? Number(((runs * 100) / balls).toFixed(1)) : null,
    fours,
    sixes,
    boundaryRuns,
    boundaryPct: runs > 0 ? Number(((boundaryRuns * 100) / runs).toFixed(1)) : null,
    wickets,
    bowledBalls,
    conceded,
    bowlingAvg: wickets > 0 ? Number((conceded / wickets).toFixed(2)) : null,
    economy: bowledBalls > 0 ? Number(((conceded * 6) / bowledBalls).toFixed(2)) : null,
    bowlingSR: wickets > 0 ? Number((bowledBalls / wickets).toFixed(1)) : null,
    bestBowling: bestW >= 0 ? `${bestW}/${bestR}` : null,
    recent: [...items].slice(0, 10),
    runProgression,
    wicketProgression,
    economyTrend,
  };
}

export function formatOversCompact(balls: number): string {
  return balls > 0 ? oversText(balls) : '0.0';
}

export type PlayerComparisonRow = {
  label: string;
  a: string;
  b: string;
  leader: 'a' | 'b' | 'tie';
};

export function compareCareerSummaries(
  a: CareerSummaryV3,
  b: CareerSummaryV3
): PlayerComparisonRow[] {
  const row = (
    label: string,
    av: number | null,
    bv: number | null,
    fmt: (v: number) => string = String,
    lowerBetter = false
  ): PlayerComparisonRow => {
    let leader: 'a' | 'b' | 'tie' = 'tie';
    if (av !== null && bv !== null && av !== bv) {
      leader = lowerBetter ? (av < bv ? 'a' : 'b') : av > bv ? 'a' : 'b';
    }
    return {
      label,
      a: av === null ? '—' : fmt(av),
      b: bv === null ? '—' : fmt(bv),
      leader,
    };
  };

  return [
    row('Matches', a.matches, b.matches),
    row('Runs', a.runs, b.runs),
    row('High score', a.highScore, b.highScore),
    row('Batting avg', a.battingAvg, b.battingAvg, (v) => v.toFixed(2)),
    row('Strike rate', a.strikeRate, b.strikeRate, (v) => v.toFixed(1)),
    row('Fours / Sixes', a.fours + a.sixes, b.fours + b.sixes, () => ''),
  ].map((r, i) =>
    i === 5 ? { ...r, a: `${a.fours}/${a.sixes}`, b: `${b.fours}/${b.sixes}` } : r
  ).concat([
    row('Wickets', a.wickets, b.wickets),
    row('Economy', a.economy, b.economy, (v) => v.toFixed(2), true),
    row('Bowling avg', a.bowlingAvg, b.bowlingAvg, (v) => v.toFixed(2), true),
  ]);
}
