import { tournamentView, type Tournament, type TournamentView } from './index.ts';

export type TeamDisciplineStatus = 'active' | 'withdrawn' | 'suspended' | 'disqualified';
export type LeagueDisciplinePolicy = 'preserve-and-walkover' | 'exclude-from-standings';

export type DisciplineRequest = {
  teamId: string;
  targetStatus: Exclude<TeamDisciplineStatus, 'active'>;
  reason: string;
  policy?: LeagueDisciplinePolicy;
};

export type DisciplineImpactPreview = {
  stage: 'pre-fixtures' | 'scheduled' | 'league' | 'knockout' | 'live-match' | 'completed';
  teamName: string;
  policy: LeagueDisciplinePolicy;
  affectedFixtureKeys: string[];
  completedPreserved: number;
  futureWalkovers: number;
  liveMatchesSuspended: number;
  doubleIneligibleFixtures: string[];
  affectsNRR: boolean;
  awardsFrozen: boolean;
  allowed: boolean;
  warnings: string[];
};

export function previewDisciplineImpact(
  t: Tournament,
  view: TournamentView,
  req: DisciplineRequest
): DisciplineImpactPreview {
  const team = t.teams.find((x) => x.id === req.teamId);
  const policy: LeagueDisciplinePolicy = req.policy ?? 'preserve-and-walkover';
  const warnings: string[] = [];

  if (!team) {
    return {
      stage: 'pre-fixtures',
      teamName: 'Unknown team',
      policy,
      affectedFixtureKeys: [],
      completedPreserved: 0,
      futureWalkovers: 0,
      liveMatchesSuspended: 0,
      doubleIneligibleFixtures: [],
      affectsNRR: false,
      awardsFrozen: false,
      allowed: false,
      warnings: ['Team not found in this tournament.'],
    };
  }

  const phase = view.finished ? 'completed' : t.phase ?? 'live';
  const involvesTeam = (f: TournamentView['fixtures'][number]) =>
    f.teams.some((x) => x?.id === req.teamId);

  const affected = view.fixtures.filter(involvesTeam);
  const completedPreserved = affected.filter((f) => f.status === 'completed').length;
  const liveMatchesSuspended = affected.filter((f) => f.status === 'live').length;
  const futureWalkovers = affected.filter((f) => f.status === 'ready' || f.status === 'waiting').length;

  const excludedAfter = new Set([...(t.excluded ?? []), req.teamId]);
  const doubleIneligibleFixtures = affected
    .filter((f) => f.stage !== 'league' && f.teams.every((x) => x && excludedAfter.has(x.id)))
    .map((f) => f.key);

  const stage: DisciplineImpactPreview['stage'] =
    phase === 'completed'
      ? 'completed'
      : phase === 'registration'
        ? 'pre-fixtures'
        : phase === 'scheduled'
          ? 'scheduled'
          : liveMatchesSuspended > 0
            ? 'live-match'
            : affected.some((f) => f.stage !== 'league')
              ? 'knockout'
              : 'league';

  if (stage === 'completed') {
    warnings.push('Tournament is completed. Championship results and awards are frozen and cannot be silently altered.');
  }
  if (liveMatchesSuspended > 0) {
    warnings.push(`${liveMatchesSuspended} live match(es) will pause scoring with all recorded deliveries preserved.`);
  }
  if (doubleIneligibleFixtures.length > 0) {
    warnings.push(`Organizer review required: both teams ineligible in ${doubleIneligibleFixtures.join(', ')}.`);
  }
  if (policy === 'exclude-from-standings' && completedPreserved > 0) {
    warnings.push(`Policy B: ${completedPreserved} completed league result(s) remain archived but are excluded from standings/NRR.`);
  }
  if (policy === 'preserve-and-walkover' && futureWalkovers > 0) {
    warnings.push(`Policy A: ${futureWalkovers} upcoming fixture(s) award walkovers without fabricating runs, wickets, or deliveries.`);
  }

  return {
    stage,
    teamName: team.name,
    policy,
    affectedFixtureKeys: affected.map((f) => f.key),
    completedPreserved,
    futureWalkovers,
    liveMatchesSuspended,
    doubleIneligibleFixtures,
    affectsNRR: policy === 'exclude-from-standings' && completedPreserved > 0,
    awardsFrozen: stage === 'completed',
    allowed: stage !== 'completed' && !t.archived && phase !== 'cancelled',
    warnings,
  };
}

export function applyDisciplineStatus(
  t: Tournament,
  view: TournamentView,
  req: DisciplineRequest
): { tournament: Tournament; preview: DisciplineImpactPreview } {
  const reason = req.reason.trim();
  if (reason.length < 3 || reason.length > 200) {
    throw new Error('Give a reason (3–200 characters).');
  }
  const preview = previewDisciplineImpact(t, view, req);
  if (!preview.allowed) {
    throw new Error(preview.warnings[0] || 'Action not permitted in current tournament state.');
  }
  const already = t.excluded?.includes(req.teamId) ?? false;
  if (already) {
    throw new Error('Team is already excluded.');
  }
  const remaining = t.teams.length - ((t.excluded?.length ?? 0) + 1);
  if (remaining < 1) {
    throw new Error('Cancel the competition instead of excluding the last eligible team.');
  }

  const next: Tournament = {
    ...t,
    excluded: [...(t.excluded ?? []), req.teamId],
    disciplinePolicies: {
      ...(t.disciplinePolicies ?? {}),
      [req.teamId]: preview.policy,
    },
    history: [
      ...(t.history ?? []),
      {
        action: `${req.targetStatus} · ${preview.teamName} (${preview.policy})`,
        reason,
        at: new Date().toISOString(),
      },
    ].slice(-100),
  };

  if (!t.bracketSeeds && view.fixtures.some((f) => f.stage !== 'league' && f.match)) {
    next.bracketSeeds = view.table.filter((r) => !r.disqualified).map((r) => r.team.id);
  }

  // Verify downstream scorecard integrity without deleting any historical matches.
  const updated = tournamentView(
    next,
    view.fixtures.flatMap((f) => (f.match ? [f.match] : [])),
    false,
    new Map(view.fixtures.flatMap((f) => (f.score ? [[f.matchId, f.score] as const] : [])))
  );
  if (updated.needsReview) {
    throw new Error('A later scorecard depends on this team.');
  }

  return { tournament: next, preview };
}

export function reinstateTeam(
  t: Tournament,
  view: TournamentView,
  teamId: string,
  reason: string
): Tournament {
  const clean = reason.trim();
  if (clean.length < 3 || clean.length > 200) {
    throw new Error('Give a reason (3–200 characters).');
  }
  if (view.finished || t.archived || t.phase === 'cancelled') {
    throw new Error('Cannot reinstate a team after the tournament is closed.');
  }
  const team = t.teams.find((x) => x.id === teamId);
  if (!team || !t.excluded?.includes(teamId)) {
    throw new Error('Team is not currently excluded.');
  }
  if (view.fixtures.some((f) => f.stage !== 'league' && f.status === 'completed')) {
    throw new Error('Knockout results already recorded; reversal is locked.');
  }
  const nextPolicies = { ...(t.disciplinePolicies ?? {}) };
  delete nextPolicies[teamId];
  return {
    ...t,
    excluded: t.excluded.filter((id) => id !== teamId),
    disciplinePolicies: Object.keys(nextPolicies).length ? nextPolicies : undefined,
    history: [
      ...(t.history ?? []),
      { action: `reinstate · ${team.name}`, reason: clean, at: new Date().toISOString() },
    ].slice(-100),
  };
}
