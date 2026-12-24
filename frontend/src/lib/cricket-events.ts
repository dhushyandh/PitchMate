import type { Command, Innings } from '../../../shared/scoring-engine/index.ts';
export type Highlight =
  'four' | 'six' | 'wicket' | 'three-wickets' | 'five-wickets' | 'fifty' | 'century' | 'over';

// Only a newly acknowledged delivery may trigger an event. Bowler and batter
// changes leave the last delivery in history and must never replay its effects.
export function cricketEvent(command: Command, innings: Innings): Highlight | undefined {
  const d = innings.history.at(-1);
  if (command.type !== 'delivery' || !d) return;
  if (d.dismissal) {
    const wickets = innings.bowlers.find((b) => b.name === d.bowler)?.wickets;
    if (d.dismissal !== 'run-out' && wickets === 3) return 'three-wickets';
    if (d.dismissal !== 'run-out' && wickets === 5) return 'five-wickets';
    return 'wicket';
  }
  const total = innings.batters.find((b) => b.name === d.batter)?.runs;
  if (total !== undefined) {
    const before = total - d.batRuns;
    if (before < 100 && total >= 100) return 'century';
    if (before < 50 && total >= 50) return 'fifty';
  }
  if (d.batRuns === 6) return 'six';
  if (d.batRuns === 4) return 'four';
  if (d.legal && innings.balls % 6 === 0) return 'over';
}
