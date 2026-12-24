import { defaultGroupCount, getFormatLimit } from './limits.ts';
import type { Format } from './index.ts';

export type ExtendedFormat = Format;

export interface FormatSpec {
  id: ExtendedFormat;
  label: string;
  shortLabel: string;
  description: string;
  icon: 'list-outline' | 'repeat-outline' | 'trophy-outline' | 'git-branch-outline' | 'podium-outline' | 'git-network-outline' | 'grid-outline' | 'layers-outline';
  minTeams: number;
  maxTeams: number;
  supportedInCurrentEngine: boolean;
  estimateMatches: (teamCount: number, groups?: number) => number;
  estimateRounds: (teamCount: number, groups?: number) => number;
  qualificationNote: string;
}

const roundRobinMatches = (n: number) => (n < 2 ? 0 : (n * (n - 1)) / 2);
const roundRobinRounds = (n: number) => (n < 2 ? 0 : n % 2 === 0 ? n - 1 : n);

export const FORMAT_SPECS: readonly FormatSpec[] = [
  {
    id: 'league',
    label: 'Single round robin',
    shortLabel: 'League',
    description: 'Every team plays every other team once. Rank #1 wins the trophy.',
    icon: 'list-outline',
    minTeams: 2,
    maxTeams: 16,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => roundRobinMatches(n),
    estimateRounds: (n) => roundRobinRounds(n),
    qualificationNote: 'Top team after all league matches wins.',
  },
  {
    id: 'league-final',
    label: 'League + final',
    shortLabel: 'League + final',
    description: 'Single league table followed by a championship final between #1 and #2.',
    icon: 'trophy-outline',
    minTeams: 2,
    maxTeams: 16,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => roundRobinMatches(n) + (n >= 2 ? 1 : 0),
    estimateRounds: (n) => roundRobinRounds(n) + (n >= 2 ? 1 : 0),
    qualificationNote: 'Top 2 teams qualify for the Final.',
  },
  {
    id: 'league-semis',
    label: 'League + semi-finals',
    shortLabel: 'League + semis',
    description: '1 vs 4 and 2 vs 3 in semi-finals, then winners meet in the Final.',
    icon: 'git-branch-outline',
    minTeams: 4,
    maxTeams: 16,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => roundRobinMatches(n) + (n >= 4 ? 3 : 0),
    estimateRounds: (n) => roundRobinRounds(n) + (n >= 4 ? 2 : 0),
    qualificationNote: 'Top 4 advance to semi-finals.',
  },
  {
    id: 'league-playoffs',
    label: 'League + playoffs',
    shortLabel: 'Playoffs',
    description: 'IPL-style playoffs: Qualifier 1, Eliminator, Qualifier 2, and Final.',
    icon: 'podium-outline',
    minTeams: 4,
    maxTeams: 16,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => roundRobinMatches(n) + (n >= 4 ? 4 : 0),
    estimateRounds: (n) => roundRobinRounds(n) + (n >= 4 ? 3 : 0),
    qualificationNote: 'Top 4 qualify; #1 & #2 get a second chance.',
  },
  {
    id: 'knockout',
    label: 'Direct knockout',
    shortLabel: 'Knockout',
    description: 'Single-elimination bracket. High seeds receive automatic byes.',
    icon: 'git-network-outline',
    minTeams: 2,
    maxTeams: 64,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => Math.max(0, n - 1),
    estimateRounds: (n) => (n < 2 ? 0 : Math.ceil(Math.log2(n))),
    qualificationNote: 'Winners advance each round until the Final.',
  },
  {
    id: 'double-round-robin',
    label: 'Double round robin',
    shortLabel: 'Double league',
    description: 'Every team plays every other team twice (home & away legs).',
    icon: 'repeat-outline',
    minTeams: getFormatLimit('double-round-robin').minTeams,
    maxTeams: getFormatLimit('double-round-robin').maxTeams,
    supportedInCurrentEngine: true,
    estimateMatches: (n) => roundRobinMatches(n) * 2,
    estimateRounds: (n) => roundRobinRounds(n) * 2,
    qualificationNote: 'Top team across both legs finishes first.',
  },
  {
    id: 'group-knockout',
    label: 'Group stage + knockout',
    shortLabel: 'Groups + KO',
    description: 'Split teams into balanced groups, then advance leaders to knockout.',
    icon: 'grid-outline',
    minTeams: getFormatLimit('group-knockout').minTeams,
    maxTeams: getFormatLimit('group-knockout').maxTeams,
    supportedInCurrentEngine: true,
    estimateMatches: (n, groups = defaultGroupCount(n)) => {
      const g = Math.max(2, groups);
      const base = Math.floor(n / g);
      const rem = n % g;
      let total = 0;
      for (let i = 0; i < g; i++) total += roundRobinMatches(base + (i < rem ? 1 : 0));
      return total + Math.max(0, g * 2 - 1);
    },
    estimateRounds: (n, groups = defaultGroupCount(n)) => roundRobinRounds(Math.ceil(n / Math.max(2, groups))) + Math.ceil(Math.log2(Math.max(2, groups) * 2)),
    qualificationNote: 'Top 2 from each group qualify for knockouts.',
  },
];

export interface MatchPreset {
  id: 'T5' | 'T6' | 'T10' | 'T20' | 'ODI' | 'CUSTOM';
  label: string;
  overs: number;
  maxOversPerBowler: number;
  ballType: 'Tennis' | 'Leather' | 'Soft' | 'Rubber';
  playersPerSide: number;
  description: string;
}

export const MATCH_PRESETS: readonly MatchPreset[] = [
  { id: 'T5', label: 'T5', overs: 5, maxOversPerBowler: 1, ballType: 'Tennis', playersPerSide: 11, description: 'Quick turf / box cricket' },
  { id: 'T6', label: 'T6', overs: 6, maxOversPerBowler: 2, ballType: 'Tennis', playersPerSide: 11, description: 'Fast club knockout' },
  { id: 'T10', label: 'T10', overs: 10, maxOversPerBowler: 2, ballType: 'Tennis', playersPerSide: 11, description: 'College & weekend league' },
  { id: 'T20', label: 'T20', overs: 20, maxOversPerBowler: 4, ballType: 'Leather', playersPerSide: 11, description: 'Standard competitive T20' },
  { id: 'ODI', label: 'ODI', overs: 50, maxOversPerBowler: 10, ballType: 'Leather', playersPerSide: 11, description: 'Full-day 50-over match' },
  { id: 'CUSTOM', label: 'Custom', overs: 8, maxOversPerBowler: 2, ballType: 'Tennis', playersPerSide: 11, description: 'Configure your own rules' },
];

export function getFormatSpec(format: ExtendedFormat): FormatSpec {
  return FORMAT_SPECS.find((f) => f.id === format) ?? FORMAT_SPECS[0];
}
