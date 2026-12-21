export type Preferences = {
  welcomeSeen: boolean;
  scoringHighlights: boolean;
  autoCelebrations: boolean;
  scoringVibration: boolean;
};

export const defaultPreferences: Preferences = {
  welcomeSeen: false,
  scoringHighlights: true,
  autoCelebrations: true,
  scoringVibration: false,
};

// Older installations have no preferences. Ignore malformed or unknown settings.
export function readPreferences(value: unknown): Preferences {
  const result = {...defaultPreferences};
  if (value && typeof value === 'object') {
    const saved = value as Record<string, unknown>;
    for (const key of Object.keys(result) as (keyof Preferences)[]) {
      if (typeof saved[key] === 'boolean') result[key] = saved[key];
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
