import { oversText, type DeliveryRecord, type Innings, type ScoreState } from '../scoring-engine/index.ts';
import type { Format } from '../tournament/index.ts';

export type LiveMatchTeamSummary = {
  name: string;
  score: string | null;
  overs: string | null;
};

export type LiveMatchCard = {
  matchId: string;
  source: 'tournament';
  tournamentId: string;
  tournamentName: string;
  fixtureKey: string;
  round: string;
  format: Format;
  overs: number;
  ground: string;
  phase: ScoreState['phase'];
  teams: [LiveMatchTeamSummary, LiveMatchTeamSummary];
  result?: string;
  updatedAt: string;
};

export type LiveMatchesPage = {
  matches: LiveMatchCard[];
  tournaments: { id: string; name: string }[];
  hasMore: boolean;
  offset: number;
};

export type NativeSpectatorSnapshot = {
  matchId: string;
  source: 'shared' | 'tournament';
  tournamentId?: string;
  tournamentName?: string;
  fixtureKey?: string;
  round?: string;
  format?: Format;
  teams: [{ name: string; players: string[] }, { name: string; players: string[] }];
  overs: number;
  ground: string;
  scorecard: ScoreState;
  version: number;
  verified: boolean;
  updatedAt?: string;
};

export type Partnership = {
  batterA: string;
  batterB: string;
  runs: number;
  balls: number;
  current: boolean;
};

/**
 * Derive batting partnerships solely from recorded delivery history.
 * Returns empty array when no delivery history exists (never fabricates data).
 */
export function derivePartnerships(innings: Innings): Partnership[] {
  const history = innings.history;
  if (!history || history.length === 0) return [];

  const out: Partnership[] = [];
  let pair: [string, string] | null = null;
  let runs = 0;
  let balls = 0;

  const samePair = (p: [string, string], a: string, b: string) => {
    const k1 = p[0].toLocaleLowerCase();
    const k2 = p[1].toLocaleLowerCase();
    const x = a.toLocaleLowerCase();
    const y = b.toLocaleLowerCase();
    return (k1 === x && k2 === y) || (k1 === y && k2 === x);
  };

  for (const d of history) {
    if (!pair) {
      pair = [d.batter, d.nonStriker];
    } else if (!samePair(pair, d.batter, d.nonStriker)) {
      out.push({ batterA: pair[0], batterB: pair[1], runs, balls, current: false });
      pair = [d.batter, d.nonStriker];
      runs = 0;
      balls = 0;
    }
    runs += d.runs;
    if (d.legal) balls += 1;
    if (d.dismissal) {
      out.push({ batterA: pair[0], batterB: pair[1], runs, balls, current: false });
      pair = null;
      runs = 0;
      balls = 0;
    }
  }

  if (pair) {
    out.push({
      batterA: pair[0],
      batterB: pair[1],
      runs,
      balls,
      current: !innings.ended,
    });
  }

  return out;
}

/** Format a readable ball-by-ball commentary line from a derived delivery record. */
export function deliveryCommentary(d: DeliveryRecord): string {
  const ballLabel = `${d.over}.${d.ball}`;
  const matchup = `${d.bowler} to ${d.batter}`;
  if (d.dismissal) {
    const who = d.outBatterName || d.batter;
    const how = d.dismissal.replace('-', ' ');
    return `${ballLabel} · WICKET! ${matchup} — ${who} (${how})`;
  }
  if (d.extra === 'wide') {
    const extraRuns = d.runs > 1 ? ` + ${d.runs - 1} run${d.runs - 1 === 1 ? '' : 's'}` : '';
    return `${ballLabel} · ${matchup}, WIDE${extraRuns}`;
  }
  if (d.extra === 'no-ball') {
    const extraRuns = d.runs > 1 ? ` + ${d.runs - 1}` : '';
    return `${ballLabel} · ${matchup}, NO BALL${extraRuns}`;
  }
  if (d.extra === 'bye' || d.extra === 'leg-bye') {
    const kind = d.extra === 'bye' ? 'bye' : 'leg bye';
    return `${ballLabel} · ${matchup}, ${d.runs} ${kind}${d.runs === 1 ? '' : 's'}`;
  }
  if (d.batRuns === 6) return `${ballLabel} · SIX! ${matchup}`;
  if (d.batRuns === 4) return `${ballLabel} · FOUR! ${matchup}`;
  if (d.runs === 0) return `${ballLabel} · ${matchup}, dot ball`;
  return `${ballLabel} · ${matchup}, ${d.runs} run${d.runs === 1 ? '' : 's'}`;
}

export function formatTeamSummary(name: string, scorecard: ScoreState, side: 0 | 1): LiveMatchTeamSummary {
  const inn = scorecard.innings.find((i) => i.batting === side);
  if (!inn) return { name, score: null, overs: null };
  return {
    name,
    score: `${inn.runs}/${inn.wickets}`,
    overs: oversText(inn.balls),
  };
}

export function isActiveSpectatorPhase(phase: ScoreState['phase']): boolean {
  return phase === 'scoring' || phase === 'innings-break';
}

export function formatRelativeUpdate(iso?: string): string {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (Number.isNaN(diffSec) || diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}
