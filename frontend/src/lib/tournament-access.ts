import type { Data, TournamentDraft } from './local-data.ts';
import type { LiveFixture, LiveTournamentDetail } from '../../../shared/live-tournament/types.ts';

// null is the on-device guest. undefined means auth has not finished loading.
export type LocalActor = string | null | undefined;

export function localOwner(data: Data, id: string): LocalActor {
  if (data.tournamentOwners && Object.hasOwn(data.tournamentOwners, id)) return data.tournamentOwners[id];
  // A previously synchronized legacy event belongs to its private backup.
  // Signing in or enabling sync alone is insufficient.
  return data.backup.markers['tournament:' + id]?.version > 0 ? data.backup.ownerId : null;
}

export function canOrganizeLocal(data: Data, id: string, actor: LocalActor) {
  return actor !== undefined && data.tournaments.some(t => t.id === id) && localOwner(data, id) === actor;
}

export type GuestLink = { id: string; createdAt: string; expiresAt: number };

export function prepareGuestLink(data: Data, id: string, actor: LocalActor): GuestLink {
  if (actor !== null || !canOrganizeLocal(data, id, actor)) throw new Error('Select a guest tournament first.');
  const t = data.tournaments.find(t => t.id === id)!;
  return { id, createdAt: t.createdAt, expiresAt: Date.now() + 5 * 60_000 };
}

// Only a sign-in initiated in the guest event can prompt for a link. Check
// ownership again inside the write queue in case a backup restored meanwhile.
export function linkGuestTournament(data: Data, link: GuestLink, account: string): Data {
  const t = data.tournaments.find(t => t.id === link.id);
  if (!account || !t || t.createdAt !== link.createdAt || !(link.expiresAt > Date.now())
      || !canOrganizeLocal(data, link.id, null)) {
    throw new Error('This event cannot be linked. Reopen it as a guest and try again.');
  }
  return { ...data, tournamentOwners: { ...data.tournamentOwners, [t.id]: account } };
}

export function draftFor(data: Data, actor: LocalActor) {
  if (actor === undefined) return undefined;
  return actor === null ? data.tournamentDraft : data.tournamentDrafts?.[actor];
}

export function writeDraft(data: Data, actor: string | null, draft?: TournamentDraft): Data {
  if (actor === null) return { ...data, tournamentDraft: draft };
  const tournamentDrafts = { ...data.tournamentDrafts };
  if (draft) tournamentDrafts[actor] = draft;
  else delete tournamentDrafts[actor];
  return { ...data, tournamentDrafts };
}

export function fixtureTournament(data: Data, matchId: string) {
  if (!matchId.startsWith('tour-')) return undefined;
  // Tournament IDs and fixture keys can both contain hyphens.
  return data.tournaments.reduce<string | undefined>((best, t) =>
    matchId.startsWith('tour-' + t.id + '-') && t.id.length > (best?.length ?? 0) ? t.id : best, undefined);
}

// An existing device may still be linked to a different account's backup.
export function canSyncTournamentRecord(data: Data, key: string, account: string) {
  const id = key.startsWith('tournament:') ? key.slice(11)
    : key.startsWith('match:tour-') ? fixtureTournament(data, key.slice(6)) : undefined;
  if (!id) {
    // A fixture can arrive before its tournament during a restore. Do not
    // upload an orphan from this device to an unknown account.
    return !key.startsWith('match:tour-') || !data.matches.some(m => m.config.id === key.slice(6));
  }
  if (!data.tournaments.some(t => t.id === id)) return true; // Fresh restore.
  return localOwner(data, id) === account;
}

export function canEditLocalMatch(data: Data, matchId: string, actor: LocalActor) {
  const id = fixtureTournament(data, matchId);
  return id === undefined ? !matchId.startsWith('tour-') : canOrganizeLocal(data, id, actor);
}

// Check changes at the serialized write boundary as well as on screen. Creator
// metadata is device-local and never part of the shared tournament payload.
export function authorizeTournamentChanges(before: Data, after: Data, actor: LocalActor): Data {
  const deny = () => { throw new Error('Only the creator can change this tournament.'); };
  if (before.tournamentOwners !== after.tournamentOwners) deny();
  if (before.tournaments !== after.tournaments) {
    const remaining = new Map(before.tournaments.map(t => [t.id, t]));
    const seen = new Set<string>();
    for (const t of after.tournaments) {
      if (seen.has(t.id)) deny();
      seen.add(t.id);
      const old = remaining.get(t.id);
      if (!old) {
        if (actor === undefined) throw new Error('Wait for your account to load.');
        after = { ...after, tournamentOwners: { ...after.tournamentOwners, [t.id]: actor } };
      } else if (old !== t && !canOrganizeLocal(before, t.id, actor)) deny();
      remaining.delete(t.id);
    }
    for (const id of remaining.keys()) if (!canOrganizeLocal(before, id, actor)) deny();
  }
  if (before.matches !== after.matches) {
    const previous = new Map(before.matches.map(m => [m.config.id, m]));
    for (const m of after.matches) {
      const id = m.config.id;
      if (previous.get(id) !== m && !canEditLocalMatch(after, id, actor)) deny();
      previous.delete(id);
    }
    for (const id of previous.keys()) if (!canEditLocalMatch(before, id, actor)) deny();
  }
  return after;
}

// Older servers only identify a scorer's currently playable assignments.
export function assignedFixtures(detail: LiveTournamentDetail): LiveFixture[] {
  return detail.role === 'scorer'
    ? detail.fixtures.filter(f => f.assignedToMe ?? f.canScore)
    : [];
}
