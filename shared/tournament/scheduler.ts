import {
  validSchedule,
  tournamentView,
  validateTournament,
  type Tournament,
  type FixtureView,
} from './index.ts';

export interface VenueConfig {
  id: string;
  name: string;
  location?: string;
  openMinutes: number; // e.g. 8 * 60 = 480 (08:00)
  closeMinutes: number; // e.g. 22 * 60 = 1320 (22:00)
  unavailableDates?: string[];
}

export interface ScheduleRequest {
  fixtures: Pick<FixtureView, 'key' | 'round' | 'teams' | 'status'>[];
  reserved?: { durationMinutes?:number; round: number; date: string; time: string; ground: string; teamIds: string[] }[];
  venues: VenueConfig[];
  startDate: string; // YYYY-MM-DD
  matchDurationMinutes: number;
  bufferMinutes: number;
  minTeamRestMinutes: number;
  maxMatchesPerTeamPerDay: number;
}

export interface ScheduledSlot {
  fixtureKey: string;
  venueId: string;
  venueName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24h canonical)
  startMin: number;
  endMin: number;
}

export interface ScheduleConflict {
  fixtureKey: string;
  code: 'NO_VENUE' | 'GROUND_OCCUPIED' | 'TEAM_REST' | 'TEAM_DAILY_LIMIT' | 'UNSCHEDULABLE';
  message: string;
}

export interface ScheduleResult {
  assignments: ScheduledSlot[];
  conflicts: ScheduleConflict[];
}

const pad = (n: number) => String(n).padStart(2, '0');

export function minutesToHHMM(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${pad(h)}:${pad(m)}`;
}

export function hhmmToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Deterministic interval-based multi-ground fixture scheduler.
 * Never treats identical start times as the only overlap condition — respects
 * match duration, prep buffer, venue operating hours, team rest, and daily caps.
 */
export function autoScheduleFixtures(req: ScheduleRequest): ScheduleResult {
  const assignments: ScheduledSlot[] = [];
  const conflicts: ScheduleConflict[] = [];

  if (!req.venues.length) {
    for (const f of req.fixtures) {
      if (f.status === 'bye') continue;
      conflicts.push({
        fixtureKey: f.key,
        code: 'NO_VENUE',
        message: 'Add at least one ground before running automatic scheduling.',
      });
    }
    return { assignments, conflicts };
  }

  if (
    !req.startDate ||
    !validSchedule({ date: req.startDate }) ||
    ![
      req.matchDurationMinutes,
      req.bufferMinutes,
      req.minTeamRestMinutes,
      req.maxMatchesPerTeamPerDay,
    ].every(Number.isInteger) ||
    req.matchDurationMinutes < 30 ||
    req.matchDurationMinutes > 600 ||
    req.minTeamRestMinutes < 0 ||
    req.minTeamRestMinutes > 720 ||
    req.maxMatchesPerTeamPerDay < 1 ||
    req.bufferMinutes < 0 ||
    req.venues.some(
      (v) =>
        v.openMinutes < 0 || v.closeMinutes > 1440 || v.closeMinutes <= v.openMinutes || !v.name.trim(),
    ) ||
    new Set(req.venues.map((v) => v.name.trim().toLowerCase())).size !== req.venues.length
  ) {
    return {
      assignments: [],
      conflicts: [
        {
          code: 'UNSCHEDULABLE',
          fixtureKey: 'Schedule',
          message: 'Check the calendar date, ground hours, duration and rest limits.',
        },
      ],
    };
  }
  const slotStep = Math.max(30, req.matchDurationMinutes + req.bufferMinutes);
  const maxDaysToSearch = 90;

  const teamDailyCount = new Map<string, number>();
  const teamIntervals = new Map<string, { date: string; start: number; end: number }[]>();
  const venueIntervals = new Map<string, { date: string; start: number; end: number }[]>();

  // Unknown finalists may be any prior winner. Reserve a safe lower bound
  // for the entire dependent round, even with a free ground and no team IDs.
  const day = (date: string) => Date.parse(date + 'T00:00:00Z') / 60000;
  const rounds = new Map<number, number>();
  const lastEnd = (round: number, end: number) => rounds.set(round, Math.max(rounds.get(round) ?? 0, end));
  for (const r of req.reserved ?? []) {
    const start = hhmmToMinutes(r.time);
    if (start === null) continue;
    const slot = { date: r.date, start, end: start + (r.durationMinutes??req.matchDurationMinutes) };
    lastEnd(r.round, day(r.date) + slot.end);
    const venue = req.venues.find((v) => v.name.trim().toLowerCase() === r.ground.trim().toLowerCase());
    if (venue) venueIntervals.set(venue.id, [...(venueIntervals.get(venue.id) ?? []), slot]);
    for (const id of r.teamIds) {
      const key = id + ':' + r.date;
      teamDailyCount.set(key, (teamDailyCount.get(key) ?? 0) + 1);
      teamIntervals.set(id, [...(teamIntervals.get(id) ?? []), slot]);
    }
  }
  const sorted = [...req.fixtures]
    .filter((f) => f.status === 'ready' || f.status === 'waiting')
    .sort((a, b) => a.round - b.round || a.key.localeCompare(b.key));

  for (const fixture of sorted) {
    const teamIds = fixture.teams.flatMap((t) => (t ? [t.id] : []));
    const unknown = teamIds.length < 2 || fixture.status === 'waiting';
    const prior = unknown
      ? [...rounds].filter(([round]) => round < fixture.round).map(([, end]) => end)
      : [];
    const latest = Math.max(0, ...prior);
    const cutoff = Math.max(
      latest + req.minTeamRestMinutes,
      prior.filter((end) => Math.floor((end - 1) / 1440) === Math.floor((latest - 1) / 1440)).length >=
        req.maxMatchesPerTeamPerDay
        ? Math.ceil(latest / 1440) * 1440
        : 0,
    );
    let placed: ScheduledSlot | null = null;

    for (let dayOffset = 0; dayOffset < maxDaysToSearch && !placed; dayOffset++) {
      const date = addDays(req.startDate, dayOffset);

      // Respect daily cap per team.
      if (
        teamIds.some(
          (tid) => (teamDailyCount.get(`${tid}:${date}`) ?? 0) >= Math.max(1, req.maxMatchesPerTeamPerDay),
        )
      ) {
        continue;
      }

      const openStart = Math.min(...req.venues.map((v) => v.openMinutes));
      const closeEnd = Math.max(...req.venues.map((v) => v.closeMinutes));

      for (
        let start = openStart;
        start + req.matchDurationMinutes <= closeEnd && !placed;
        start += slotStep
      ) {
        if (day(date) + start < cutoff) continue;
        const end = start + req.matchDurationMinutes;

        for (const venue of req.venues) {
          if (venue.unavailableDates?.includes(date)) continue;
          if (start < venue.openMinutes || end > venue.closeMinutes) continue;

          // Check ground overlap including buffer.
          const vBusy = venueIntervals.get(venue.id) ?? [];
          if (
            vBusy.some(
              (slot) =>
                slot.date === date &&
                intervalsOverlap(start, end + req.bufferMinutes, slot.start, slot.end + req.bufferMinutes),
            )
          ) {
            continue;
          }

          // Check team rest interval.
          const tConflict = teamIds.some((tid) => {
            const busy = teamIntervals.get(tid) ?? [];
            return busy.some((slot) =>
              intervalsOverlap(
                day(date) + start,
                day(date) + end,
                day(slot.date) + slot.start - req.minTeamRestMinutes,
                day(slot.date) + slot.end + req.minTeamRestMinutes,
              ),
            );
          });
          if (tConflict) continue;

          placed = {
            fixtureKey: fixture.key,
            venueId: venue.id,
            venueName: venue.name,
            date,
            time: minutesToHHMM(start),
            startMin: start,
            endMin: end,
          };

          venueIntervals.set(venue.id, [...vBusy, { date, start, end }]);
          for (const tid of teamIds) {
            const key = `${tid}:${date}`;
            teamDailyCount.set(key, (teamDailyCount.get(key) ?? 0) + 1);
            const busy = teamIntervals.get(tid) ?? [];
            teamIntervals.set(tid, [...busy, { date, start, end }]);
          }
          break;
        }
      }
    }

    if (placed) {
      lastEnd(fixture.round, day(placed.date) + placed.endMin);
      assignments.push(placed);
    } else {
      conflicts.push({
        fixtureKey: fixture.key,
        code: 'UNSCHEDULABLE',
        message: `Could not find an available slot for ${fixture.key} within ${maxDaysToSearch} days. Add another ground or reduce rest/daily limits.`,
      });
    }
  }

  return { assignments, conflicts };
}

/**
 * Checks whether a single manually edited schedule conflicts with existing slots.
 */
export function detectScheduleConflicts(
  candidate: { fixtureKey: string; date: string; time: string; ground: string; teamIds: string[] },
  existing: { fixtureKey: string; date?: string; time?: string; ground?: string; teamIds: string[] }[],
  durationMinutes = 120,
): ScheduleConflict[] {
  const start = hhmmToMinutes(candidate.time);
  if (start === null) return [];
  const end = start + durationMinutes;
  const venueNorm = candidate.ground.trim().toLowerCase();
  const found: ScheduleConflict[] = [];

  for (const other of existing) {
    if (other.fixtureKey === candidate.fixtureKey || other.date !== candidate.date || !other.time) continue;
    const oStart = hhmmToMinutes(other.time);
    if (oStart === null) continue;
    const oEnd = oStart + durationMinutes;
    if (!intervalsOverlap(start, end, oStart, oEnd)) continue;

    if (venueNorm && (other.ground ?? '').trim().toLowerCase() === venueNorm) {
      found.push({
        fixtureKey: candidate.fixtureKey,
        code: 'GROUND_OCCUPIED',
        message: `This ground is occupied from ${minutesToHHMM(oStart)} to ${minutesToHHMM(oEnd)} by ${other.fixtureKey}.`,
      });
    }
    if (candidate.teamIds.some((tid) => other.teamIds.includes(tid))) {
      found.push({
        fixtureKey: candidate.fixtureKey,
        code: 'TEAM_REST',
        message: `A participating team already has match ${other.fixtureKey} overlapping ${minutesToHHMM(oStart)}–${minutesToHHMM(oEnd)}.`,
      });
    }
  }

  return found;
}

export type PlanOptions = Omit<ScheduleRequest, 'fixtures' | 'reserved'>;
type Games = Parameters<typeof tournamentView>[1];
export function planSchedule(t: Tournament, matches: Games, options: PlanOptions) {
  const view = tournamentView(t, matches, false);
  if (
    t.archived ||
    view.finished ||
    view.needsReview ||
    ['paused', 'cancelled', 'registration'].includes(t.phase ?? '')
  )
    throw new Error('This competition cannot be scheduled right now.');
  const reserved: NonNullable<ScheduleRequest['reserved']> = [];
  const fixtures = view.fixtures.filter((f) => {
    if (f.status === 'bye' || f.status === 'no-result') return false;
    if (f.edit.date && f.edit.time) {
      reserved.push({
        durationMinutes:f.edit.durationMinutes,
        date: f.edit.date,
        time: f.edit.time,
        ground: f.edit.ground || t.ground,
        round: f.round,
        teamIds: f.teams.flatMap((team) => (team ? [team.id] : [])),
      });
      return false;
    }
    return !f.match && (f.status === 'ready' || f.status === 'waiting');
  });
  const result = autoScheduleFixtures({ ...options, fixtures, reserved });
  const revision = JSON.stringify([
    t,
    view.fixtures.map((f) => [f.key, f.status, f.match?.events.length, f.match?.events.at(-1)?.id]),
    options,
  ]);
  return { ...result, revision };
}
export function applyPlan(
  t: Tournament,
  matches: Games,
  options: PlanOptions,
  preview: ReturnType<typeof planSchedule>,
  at: string,
) {
  const current = planSchedule(t, matches, options);
  if (
    current.revision !== preview.revision ||
    JSON.stringify(current.assignments) !== JSON.stringify(preview.assignments)
  )
    throw new Error('Fixtures or settings changed. Preview again.');
  if (!current.assignments.length || current.conflicts.length)
    throw new Error('Resolve all conflicts before saving.');
  const edits = { ...t.edits };
  for (const slot of current.assignments)
    edits[slot.fixtureKey] = {
      ...edits[slot.fixtureKey],
      durationMinutes:options.matchDurationMinutes,
      date: slot.date,
      time: slot.time,
      ground: slot.venueName,
    };
  const next: Tournament = {
    ...t,
    edits,
    phase: t.phase ?? 'scheduled',
    history: [
      ...(t.history ?? []),
      { action: 'auto_schedule', reason: current.assignments.length + ' fixtures scheduled', at },
    ].slice(-100),
  };
  validateTournament(next);
  return next;
}
