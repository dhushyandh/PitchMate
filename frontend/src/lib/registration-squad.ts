import type { ClubTeamDetail } from '../../../shared/cricket/types.ts';

// Use every registered player, preserving the roster order except where the
// captain or keeper needs to take a place in the starting XI.
export function registrationSquad(team: ClubTeamDetail, cap: number): string[] {
  const members = team.members ?? [];
  const limit = Math.min(cap, 15);
  if (!team.isOwner) throw new Error('Only the registered team owner can apply.');
  if (members.length < 11 || members.length > limit || new Set(members.map(m => m.id)).size !== members.length) {
    throw new Error(`${team.name} has ${members.length} players. Update the team to ${limit === 11 ? 'exactly 11' : '11–' + limit} distinct players before registering.`);
  }
  const captain = members.find(m => m.scoreName === team.captain);
  const keeper = members.find(m => m.scoreName === team.keeper);
  if (!captain || !keeper) throw new Error('Set a captain and wicketkeeper from the current team before registering.');
  const starters = new Set([captain.id, keeper.id]);
  for (const m of members) {
    if (starters.size === 11) break;
    starters.add(m.id);
  }
  const ids = members.map(m => m.id);
  return [...ids.filter(id => starters.has(id)), ...ids.filter(id => !starters.has(id))];
}
