import type { Leader } from './index.ts';

export type AwardId =
  | 'orange-cap'
  | 'purple-cap'
  | 'best-strike-rate'
  | 'best-economy'
  | 'most-sixes'
  | 'player-of-tournament';

export interface AwardSuggestion {
  id: AwardId;
  title: string;
  criteria: string;
  winner?: {
    playerKey: string;
    name: string;
    teamName: string;
    valueLabel: string;
    detailLabel: string;
  };
  tiedCount: number;
  eligibleCount: number;
}

export interface AwardThresholds {
  minBallsForSR?: number;
  minOversForEconomy?: number;
}

/**
 * Generates transparent automatic tournament award suggestions derived strictly
 * from recorded scorecards (zero fabricated or estimated numbers).
 */
export function suggestTournamentAwards(
  leaders: readonly Leader[],
  thresholds: AwardThresholds = {}
): AwardSuggestion[] {
  const minBalls = thresholds.minBallsForSR ?? 12;
  const minBallsBowled = (thresholds.minOversForEconomy ?? 2) * 6;

  const batters = leaders.filter((p) => p.batted && p.runs > 0);
  const bowlers = leaders.filter((p) => p.bowled && p.wickets > 0);
  const srEligible = leaders.filter((p) => p.batted && p.balls >= minBalls);
  const econEligible = leaders.filter((p) => p.bowled && p.bowledBalls >= minBallsBowled);
  const sixHitters = leaders.filter((p) => p.batted && p.sixes > 0);

  const pickTop = <T extends Leader>(
    list: readonly T[],
    score: (p: T) => number,
    tieBreak: (p: T) => number
  ): { winner?: T; tiedCount: number } => {
    if (!list.length) return { tiedCount: 0 };
    const sorted = [...list].sort((a, b) => score(b) - score(a) || tieBreak(b) - tieBreak(a));
    const topScore = score(sorted[0]);
    const tiedCount = sorted.filter((p) => score(p) === topScore).length;
    return { winner: sorted[0], tiedCount };
  };

  const orange = pickTop(batters, (p) => p.runs, (p) => (p.balls ? p.runs / p.balls : 0));
  const purple = pickTop(bowlers, (p) => p.wickets, (p) => -p.conceded);
  const sr = pickTop(srEligible, (p) => (p.runs * 100) / p.balls, (p) => p.runs);
  const econ = pickTop(econEligible, (p) => -(p.conceded * 6) / p.bowledBalls, (p) => p.wickets);
  const sixes = pickTop(sixHitters, (p) => p.sixes, (p) => p.runs);

  // Transparent MVP formula: 1 pt/run + 20 pts/wicket + 1 pt/four + 2 pts/six.
  const mvpScore = (p: Leader) => p.runs + p.wickets * 20 + p.fours + p.sixes * 2;
  const mvpEligible = leaders.filter((p) => mvpScore(p) > 0);
  const mvp = pickTop(mvpEligible, mvpScore, (p) => p.runs + p.wickets * 10);

  return [
    {
      id: 'orange-cap',
      title: 'Orange Cap',
      criteria: 'Most runs scored',
      winner: orange.winner
        ? {
            playerKey: orange.winner.key,
            name: orange.winner.name,
            teamName: orange.winner.team.name,
            valueLabel: `${orange.winner.runs} runs`,
            detailLabel: `${orange.winner.matches} mat · HS ${orange.winner.highScore}`,
          }
        : undefined,
      tiedCount: orange.tiedCount,
      eligibleCount: batters.length,
    },
    {
      id: 'purple-cap',
      title: 'Purple Cap',
      criteria: 'Most bowler-attributed wickets',
      winner: purple.winner
        ? {
            playerKey: purple.winner.key,
            name: purple.winner.name,
            teamName: purple.winner.team.name,
            valueLabel: `${purple.winner.wickets} wkts`,
            detailLabel: `${purple.winner.matches} mat · ${purple.winner.conceded} runs`,
          }
        : undefined,
      tiedCount: purple.tiedCount,
      eligibleCount: bowlers.length,
    },
    {
      id: 'most-sixes',
      title: 'Most Sixes',
      criteria: 'Highest recorded six count',
      winner: sixes.winner
        ? {
            playerKey: sixes.winner.key,
            name: sixes.winner.name,
            teamName: sixes.winner.team.name,
            valueLabel: `${sixes.winner.sixes} sixes`,
            detailLabel: `${sixes.winner.runs} runs · ${sixes.winner.fours} fours`,
          }
        : undefined,
      tiedCount: sixes.tiedCount,
      eligibleCount: sixHitters.length,
    },
    {
      id: 'best-strike-rate',
      title: 'Best Strike Rate',
      criteria: `Minimum ${minBalls} balls faced`,
      winner: sr.winner
        ? {
            playerKey: sr.winner.key,
            name: sr.winner.name,
            teamName: sr.winner.team.name,
            valueLabel: ((sr.winner.runs * 100) / sr.winner.balls).toFixed(1),
            detailLabel: `${sr.winner.runs} (${sr.winner.balls} balls)`,
          }
        : undefined,
      tiedCount: sr.tiedCount,
      eligibleCount: srEligible.length,
    },
    {
      id: 'best-economy',
      title: 'Best Economy',
      criteria: `Minimum ${Math.round(minBallsBowled / 6)} overs bowled`,
      winner: econ.winner
        ? {
            playerKey: econ.winner.key,
            name: econ.winner.name,
            teamName: econ.winner.team.name,
            valueLabel: ((econ.winner.conceded * 6) / econ.winner.bowledBalls).toFixed(2),
            detailLabel: `${econ.winner.wickets} wkts · ${econ.winner.conceded} runs`,
          }
        : undefined,
      tiedCount: econ.tiedCount,
      eligibleCount: econEligible.length,
    },
    {
      id: 'player-of-tournament',
      title: 'Player of the Tournament',
      criteria: '1/run · 20/wkt · 1/four · 2/six',
      winner: mvp.winner
        ? {
            playerKey: mvp.winner.key,
            name: mvp.winner.name,
            teamName: mvp.winner.team.name,
            valueLabel: `${mvpScore(mvp.winner)} pts`,
            detailLabel: `${mvp.winner.runs} runs · ${mvp.winner.wickets} wkts`,
          }
        : undefined,
      tiedCount: mvp.tiedCount,
      eligibleCount: mvpEligible.length,
    },
  ];
}
