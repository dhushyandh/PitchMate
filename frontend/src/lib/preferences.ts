export type ThemeMode = 'system' | 'light' | 'dark';

export type Preferences = {
  welcomeSeen: boolean;
  scoringHighlights: boolean;
  autoCelebrations: boolean;
  scoringVibration: boolean;
  theme: ThemeMode;
};

export const defaultPreferences: Preferences = {
  welcomeSeen: false,
  scoringHighlights: true,
  autoCelebrations: true,
  scoringVibration: false,
  theme: 'system',
};

// Older installations have no preferences. Ignore malformed or unknown settings.
export function readPreferences(value: unknown): Preferences {
  const result = {...defaultPreferences};
  if (value && typeof value === 'object') {
    const saved = value as Record<string, unknown>;
    if (typeof saved.welcomeSeen === 'boolean') result.welcomeSeen = saved.welcomeSeen;
    if (typeof saved.scoringHighlights === 'boolean') result.scoringHighlights = saved.scoringHighlights;
    if (typeof saved.autoCelebrations === 'boolean') result.autoCelebrations = saved.autoCelebrations;
    if (typeof saved.scoringVibration === 'boolean') result.scoringVibration = saved.scoringVibration;
    if (saved.theme === 'system' || saved.theme === 'light' || saved.theme === 'dark') {
      result.theme = saved.theme;
    }
  }
  return result;
}

export function shouldShowWelcome(
  preferences: Preferences,
  existing: {name: string; matches: unknown[]; teams: unknown[]; sharedMatches: unknown[]},
  signedIn: boolean,
): boolean {
  return !preferences.welcomeSeen && !signedIn && !existing.name.trim()
    && !existing.matches.length && !existing.teams.length && !existing.sharedMatches.length;
}
