import type { Data } from './local-data.ts';
import { EMPTY_BACKUP } from './backup-state.ts';
import { canEditLocalMatch, draftFor, localOwner, writeDraft, type LocalActor } from './tournament-access.ts';

// Only remove records that this player can edit. Shared match links, sign-in,
// scoring outbox and preferences are independent of the cricket record store.
export function clearRecords(data: Data, actor: LocalActor): Data {
  if (actor === undefined) throw new Error('Wait for sign-in to finish.');
  if (data.backup.ownerId && data.backup.ownerId !== actor)
    throw new Error('Sign in to the account that owns this backup to clear its records.');
  const base = draftFor(data, actor) ? writeDraft(data, actor) : data;
  return {
    ...base,
    matches: data.matches.filter(m => !canEditLocalMatch(data, m.config.id, actor)),
    tournaments: data.tournaments.filter(t => localOwner(data, t.id) !== actor),
    teams: [],
    removedSquads: [],
    localPlayers: [],
    playerLinks: [],
    localProfile: undefined,
    name: '',
    // Do not let a local clear become a synced deletion or an immediate restore.
    backup: EMPTY_BACKUP,
  };
}
