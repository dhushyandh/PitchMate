import { derive, type Match, type Team } from '../../../shared/scoring-engine/index.ts';
import { validateTournament } from '../../../shared/tournament/index.ts';
import { backupKey, validBackupKey, type BackupItem } from '../../../shared/backup/types.ts';
import type { Data } from './local-data.ts';

function validTeam(team: Team) {
  return (
    typeof team.id === 'string' &&
    !!team.id &&
    typeof team.name === 'string' &&
    !!team.name.trim() &&
    Array.isArray(team.players) &&
    team.players.every((p) => typeof p === 'string')
  );
}
export function playable(match: Match) {
  try {
    const c = match.config;
    if (
      !c.id ||
      typeof c.id !== 'string' ||
      typeof c.createdAt !== 'string' ||
      typeof c.ground !== 'string' ||
      c.teams.length !== 2 ||
      !c.teams.every(validTeam) ||
      !Array.isArray(match.events)
    )
      return false;
    derive(match);
    return true;
  } catch {
    return false;
  }
}
export class InvalidRestore extends Error {
  constructor() {
    super('This backup record cannot be opened safely. The original was kept.');
  }
}
export function checkedItem(key: string, item: BackupItem): BackupItem {
  try {
    const r = item.record;
    if (
      !validBackupKey(key) ||
      item.key !== key ||
      backupKey(r) !== key ||
      !Number.isInteger(item.version) ||
      item.version < 1
    )
      throw new InvalidRestore();
    switch (r.kind) {
      case 'match':
        if (!playable(r.match)) throw new InvalidRestore();
        break;
      case 'tournament':
        validateTournament(r.tournament);
        break;
      case 'team':
        if (!validTeam(r.team)) throw new InvalidRestore();
        break;
      case 'identity':
        if (!Array.isArray(r.link.names) || !r.link.names.every((n) => typeof n === 'string'))
          throw new InvalidRestore();
        break;
      case 'profile':
        if (typeof r.name !== 'string') throw new InvalidRestore();
        break;
      default:
        throw new InvalidRestore();
    }
    return item;
  } catch {
    throw new InvalidRestore();
  }
}

// Keep incompatible rows outside the rendered data. Never write the filtered
// view back as the whole store, including on web or after a pull to refresh.
export function recover(data: Data, startup = true) {
  // Legacy builds didn't mark interrupted initial restores.
  if(startup&&data.backup.enabled&&(data.backup.restoring||!data.backup.lastSyncedAt)){
    data={...data,backup:{...data.backup,restoring:true,enabled:false}};
  }
  const hidden: Match[] = [],
    matches: Match[] = [];
  for (const m of data.matches) (playable(m) ? matches : hidden).push(m);
  if (!hidden.length) return { visible: data, hidden };
  return { visible: { ...data, matches, backup: { ...data.backup, enabled: false } }, hidden };
}
export function withOriginals(visible: Data, hidden: Match[]): Data {
  if (!hidden.length) return visible;
  if (visible.backup.enabled) throw new Error('Backup paused to protect unreadable matches.');
  const ids = new Set(hidden.map((m) => m?.config?.id));
  if (visible.matches.some((m) => ids.has(m.config.id)))
    throw new Error('This scorecard needs recovery. Its original is still on the device.');
  return { ...visible, matches: [...visible.matches, ...hidden] };
}
