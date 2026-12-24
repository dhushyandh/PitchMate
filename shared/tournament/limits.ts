import type { Format } from './index.ts';

export interface FormatLimit {
  minTeams: number;
  maxTeams: number;
  recommendGroupsAbove?: number;
  maxFixtures: number;
}

/**
 * Single authoritative competition limits configuration shared across
 * validation, fixture generation, scheduling, backend schemas, and UI.
 */
export const FORMAT_LIMITS: Record<Format, FormatLimit> = {
  league: {
    minTeams: 2,
    maxTeams: 16,
    recommendGroupsAbove: 10,
    maxFixtures: 120,
  },
  'double-round-robin': {
    minTeams: 2,
    maxTeams: 12,
    recommendGroupsAbove: 8,
    maxFixtures: 132,
  },
  'league-final': {
    minTeams: 2,
    maxTeams: 16,
    recommendGroupsAbove: 10,
    maxFixtures: 121,
  },
  'league-semis': {
    minTeams: 4,
    maxTeams: 16,
    recommendGroupsAbove: 10,
    maxFixtures: 123,
  },
  'league-playoffs': {
    minTeams: 4,
    maxTeams: 16,
    recommendGroupsAbove: 10,
    maxFixtures: 124,
  },
  knockout: {
    minTeams: 2,
    maxTeams: 64,
    maxFixtures: 63,
  },
  'group-knockout': {
    minTeams: 6,
    maxTeams: 64,
    maxFixtures: 256,
  },
};

export const ABSOLUTE_MAX_TEAMS = 64;
export const ABSOLUTE_MAX_FIXTURES = 256;

export function getFormatLimit(format: Format): FormatLimit {
  return FORMAT_LIMITS[format] ?? FORMAT_LIMITS.league;
}

/**
 * Picks a balanced default group count for group-knockout competitions.
 * Example: 32 teams -> 8 groups of 4 (48 group matches + 15 KO = 63 total).
 */
export function defaultGroupCount(teamCount: number): number {
  if (teamCount <= 8) return 2;
  if (teamCount <= 16) return 4;
  if (teamCount <= 32) return 8;
  return Math.min(16, Math.max(8, Math.floor(teamCount / 4)));
}

export function largeLeagueWarning(format: Format, teamCount: number): string | null {
  const limit = getFormatLimit(format);
  if (limit.recommendGroupsAbove && teamCount > limit.recommendGroupsAbove) {
    const matches = format === 'double-round-robin'
      ? teamCount * (teamCount - 1)
      : (teamCount * (teamCount - 1)) / 2;
    return `${teamCount} teams creates ${matches}+ league matches. Consider Groups + Knockout for a faster schedule.`;
  }
  return null;
}
