export interface PointsConfig {
  win: number;
  loss: number;
  tie: number;
  noResult: number;
  walkoverWin: number;
  walkoverLoss: number;
}

export const DEFAULT_POINTS: PointsConfig = {
  win: 2,
  loss: 0,
  tie: 1,
  noResult: 1,
  walkoverWin: 2,
  walkoverLoss: 0,
};

export type InningsNrrInput = {
  runsFor: number;
  ballsFaced: number;
  runsAgainst: number;
  ballsBowled: number;
  penaltyRunsFor?: number;
  penaltyRunsAgainst?: number;
};

/**
 * Authoritative aggregate Net Run Rate calculator using legal balls (never decimal overs).
 * Returns null if either aggregate legal-ball count is zero so callers never display NaN/Infinity.
 */
export function calculateNRR(input: InningsNrrInput): number | null {
  if (input.ballsFaced <= 0 || input.ballsBowled <= 0) return null;
  const forRate = ((input.runsFor + (input.penaltyRunsFor ?? 0)) * 6) / input.ballsFaced;
  const againstRate = ((input.runsAgainst + (input.penaltyRunsAgainst ?? 0)) * 6) / input.ballsBowled;
  return Number((forRate - againstRate).toFixed(3));
}

/**
 * Returns the legal balls to credit for NRR:
 * - All-out innings always count the full scheduled quota (maxOvers * 6).
 * - Successful chases and incomplete innings count actual legal balls faced.
 */
export function nrrLegalBalls(actualLegalBalls: number, maxOvers: number, allOut: boolean): number {
  const quota = Math.max(0, Math.floor(maxOvers * 6));
  if (allOut) return quota;
  return Math.max(0, actualLegalBalls);
}
