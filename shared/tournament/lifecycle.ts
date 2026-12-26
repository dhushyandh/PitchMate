import type { Phase, Tournament, TournamentView } from './index.ts';

export type TournamentStatus =
  | 'DRAFT'
  | 'REGISTRATION_OPEN'
  | 'REGISTRATION_CLOSED'
  | 'FIXTURES_READY'
  | 'SCHEDULED'
  | 'LIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ARCHIVED';

export type TournamentRole =
  | 'OWNER'
  | 'ADMIN'
  | 'SCORER'
  | 'UMPIRE'
  | 'TEAM_MANAGER'
  | 'PLAYER'
  | 'VIEWER';

export type RegistrationStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'REJECTED'
  | 'WAITLISTED'
  | 'WITHDRAWN';

export type TournamentPermission =
  | 'edit_tournament'
  | 'approve_teams'
  | 'edit_fixtures'
  | 'assign_scorers'
  | 'score_match'
  | 'submit_squad'
  | 'disqualify_team'
  | 'pause_tournament'
  | 'cancel_tournament'
  | 'transfer_ownership'
  | 'manage_awards'
  | 'view_public';

// Membership alone never grants tournament management. Only live_tournaments.owner_id
// identifies the organizer. Scoring and squad submissions also require their scoped checks.
const PERMISSION_MATRIX: Record<TournamentPermission, readonly TournamentRole[]> = {
  edit_tournament: ['OWNER'],
  approve_teams: ['OWNER'],
  edit_fixtures: ['OWNER'],
  assign_scorers: ['OWNER'],
  score_match: ['OWNER', 'SCORER'],
  submit_squad: ['OWNER', 'TEAM_MANAGER'],
  disqualify_team: ['OWNER'],
  pause_tournament: ['OWNER'],
  cancel_tournament: ['OWNER'],
  transfer_ownership: ['OWNER'],
  manage_awards: ['OWNER'],
  view_public: ['OWNER', 'ADMIN', 'SCORER', 'UMPIRE', 'TEAM_MANAGER', 'PLAYER', 'VIEWER'],
};

export function hasPermission(role: TournamentRole, permission: TournamentPermission): boolean {
  return PERMISSION_MATRIX[permission].includes(role);
}

export function assertPermission(role: TournamentRole, permission: TournamentPermission): void {
  if (!hasPermission(role, permission)) {
    throw new Error(`Role ${role} is not permitted to perform ${permission.replace(/_/g, ' ')}.`);
  }
}

export const ALLOWED_TRANSITIONS: Record<TournamentStatus, readonly TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN', 'FIXTURES_READY', 'CANCELLED', 'ARCHIVED'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'CANCELLED'],
  REGISTRATION_CLOSED: ['FIXTURES_READY', 'REGISTRATION_OPEN', 'CANCELLED'],
  FIXTURES_READY: ['SCHEDULED', 'LIVE', 'CANCELLED'],
  SCHEDULED: ['LIVE', 'PAUSED', 'CANCELLED'],
  LIVE: ['PAUSED', 'COMPLETED', 'CANCELLED'],
  PAUSED: ['LIVE', 'CANCELLED'],
  COMPLETED: ['ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function canTransition(from: TournamentStatus, to: TournamentStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface TransitionContext {
  teamCount: number;
  minTeams: number;
  pendingApplications?: number;
  fixtureCount?: number;
  unresolvedFixtures?: number;
  hasStartedMatches?: boolean;
}

export function validateTransition(
  from: TournamentStatus,
  to: TournamentStatus,
  ctx: TransitionContext
): { ok: true } | { ok: false; code: string; message: string } {
  if (!canTransition(from, to)) {
    return {
      ok: false,
      code: 'INVALID_TRANSITION',
      message: `Cannot move tournament from ${statusLabel(from)} to ${statusLabel(to)}.`,
    };
  }
  if (to === 'FIXTURES_READY') {
    if (ctx.teamCount < ctx.minTeams) {
      return {
        ok: false,
        code: 'INSUFFICIENT_TEAMS',
        message: `Add at least ${ctx.minTeams} teams before generating fixtures.`,
      };
    }
    if ((ctx.pendingApplications ?? 0) > 0) {
      return {
        ok: false,
        code: 'UNRESOLVED_APPLICATIONS',
        message: `Review ${ctx.pendingApplications} pending application${ctx.pendingApplications === 1 ? '' : 's'} before generating fixtures.`,
      };
    }
  }
  if (to === 'LIVE') {
    if (ctx.teamCount < ctx.minTeams) {
      return {
        ok: false,
        code: 'INSUFFICIENT_TEAMS',
        message: `Add at least ${ctx.minTeams} teams before starting the tournament.`,
      };
    }
    if (ctx.fixtureCount !== undefined && ctx.fixtureCount === 0) {
      return {
        ok: false,
        code: 'NO_FIXTURES',
        message: 'Generate fixtures before starting the tournament.',
      };
    }
  }
  if (to === 'COMPLETED' && (ctx.unresolvedFixtures ?? 0) > 0) {
    return {
      ok: false,
      code: 'UNRESOLVED_FIXTURES',
      message: `${ctx.unresolvedFixtures} fixture${ctx.unresolvedFixtures === 1 ? '' : 's'} must be resolved before completing the tournament.`,
    };
  }
  return { ok: true };
}

export function statusLabel(status: TournamentStatus): string {
  switch (status) {
    case 'DRAFT': return 'Draft';
    case 'REGISTRATION_OPEN': return 'Registration open';
    case 'REGISTRATION_CLOSED': return 'Registration closed';
    case 'FIXTURES_READY': return 'Fixtures ready';
    case 'SCHEDULED': return 'Scheduled';
    case 'LIVE': return 'Live';
    case 'PAUSED': return 'Paused';
    case 'COMPLETED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    case 'ARCHIVED': return 'Archived';
  }
}

export function deriveTournamentStatus(t: Tournament, view?: Pick<TournamentView, 'finished' | 'completed' | 'total'>): TournamentStatus {
  if (t.archived) return 'ARCHIVED';
  if (t.phase === 'cancelled') return 'CANCELLED';
  if (view?.finished) return 'COMPLETED';
  if (t.phase === 'paused') return 'PAUSED';
  if (t.phase === 'registration') return 'REGISTRATION_OPEN';
  if (t.phase === 'scheduled') return 'SCHEDULED';
  if (t.phase === 'live') return 'LIVE';
  if (t.teams.length < 2) return 'DRAFT';
  if ((view?.completed ?? 0) > 0) return 'LIVE';
  const hasSchedule = Object.values(t.edits).some((e) => e.date);
  return hasSchedule ? 'SCHEDULED' : 'FIXTURES_READY';
}

export function toLegacyPhase(status: TournamentStatus): Phase | undefined {
  switch (status) {
    case 'REGISTRATION_OPEN': return 'registration';
    case 'REGISTRATION_CLOSED':
    case 'FIXTURES_READY':
    case 'SCHEDULED': return 'scheduled';
    case 'LIVE': return 'live';
    case 'PAUSED': return 'paused';
    case 'CANCELLED': return 'cancelled';
    default: return undefined;
  }
}

export interface NextActionHint {
  title: string;
  detail: string;
  actionLabel: string;
  target: 'manage' | 'fixtures' | 'table' | 'awards' | 'edit' | 'none';
}

export function getNextActionHint(
  status: TournamentStatus,
  stats: { teamCount: number; completed: number; total: number; pendingApplications?: number; unscheduledCount?: number; needsTieBreak?: boolean }
): NextActionHint {
  if (status === 'DRAFT') {
    return {
      title: 'Finish tournament setup',
      detail: `${stats.teamCount} team${stats.teamCount === 1 ? '' : 's'} added. Complete rules and squads to generate fixtures.`,
      actionLabel: 'Edit setup',
      target: 'edit',
    };
  }
  if (status === 'REGISTRATION_OPEN') {
    const pending = stats.pendingApplications ?? 0;
    return {
      title: pending > 0 ? `Review ${pending} pending application${pending === 1 ? '' : 's'}` : 'Registration is open',
      detail: `${stats.teamCount} team${stats.teamCount === 1 ? '' : 's'} approved. Close registration when squads are ready.`,
      actionLabel: 'Manage entries',
      target: 'manage',
    };
  }
  if (status === 'REGISTRATION_CLOSED' || status === 'FIXTURES_READY') {
    const unsched = stats.unscheduledCount ?? 0;
    return {
      title: unsched > 0 ? `${unsched} match${unsched === 1 ? '' : 'es'} need scheduling` : 'Fixtures ready to review',
      detail: 'Assign dates, grounds, and scorers before starting the competition.',
      actionLabel: 'Open matches',
      target: 'fixtures',
    };
  }
  if (status === 'SCHEDULED') {
    return {
      title: 'Ready for match day',
      detail: `${stats.total} fixture${stats.total === 1 ? '' : 's'} scheduled. Start the tournament when play begins.`,
      actionLabel: 'Start scoring',
      target: 'fixtures',
    };
  }
  if (status === 'LIVE') {
    if (stats.needsTieBreak) {
      return {
        title: 'Knockout tie-break required',
        detail: 'Record the tie-break winner to unlock the next round.',
        actionLabel: 'Resolve tie',
        target: 'fixtures',
      };
    }
    return {
      title: `${stats.completed} of ${stats.total} matches resolved`,
      detail: 'Score upcoming fixtures or inspect the latest standings.',
      actionLabel: 'View matches',
      target: 'fixtures',
    };
  }
  if (status === 'PAUSED') {
    return {
      title: 'Tournament paused',
      detail: 'Scoring is temporarily suspended. All records remain safe.',
      actionLabel: 'Resume event',
      target: 'manage',
    };
  }
  if (status === 'COMPLETED') {
    return {
      title: 'Tournament completed',
      detail: 'Review final standings, confirm awards, and share the champions poster.',
      actionLabel: 'View awards',
      target: 'awards',
    };
  }
  if (status === 'CANCELLED') {
    return {
      title: 'Tournament cancelled',
      detail: 'Historical scorecards remain readable. Further scoring is disabled.',
      actionLabel: 'View matches',
      target: 'fixtures',
    };
  }
  return {
    title: 'Archived competition',
    detail: 'Read-only historical record preserved on this device.',
    actionLabel: 'View table',
    target: 'table',
  };
}
