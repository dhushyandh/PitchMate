import test from 'node:test';
import assert from 'node:assert/strict';
import { autoScheduleFixtures, hhmmToMinutes, type VenueConfig } from './scheduler.ts';

const venues: VenueConfig[] = [
  { id: 'v1', name: 'Ground A', openMinutes: 9 * 60, closeMinutes: 20 * 60 },
  { id: 'v2', name: 'Ground B', openMinutes: 9 * 60, closeMinutes: 20 * 60 },
];

const semiFixtures = [
  { key: 'S1', round: 1, status: 'ready' as const, teams: [{ id: 't1', name: 'T1', players: [] }, { id: 't4', name: 'T4', players: [] }] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }] },
  { key: 'S2', round: 1, status: 'ready' as const, teams: [{ id: 't2', name: 'T2', players: [] }, { id: 't3', name: 'T3', players: [] }] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }] },
  { key: 'F1', round: 2, status: 'waiting' as const, teams: [null, null] as [null, null] },
];

test('mandatory regression: two 9am semis (120m, 60m rest, max 1/day) push final to next day', () => {
  const res = autoScheduleFixtures({
    fixtures: semiFixtures,
    venues,
    startDate: '2026-12-26',
    matchDurationMinutes: 120,
    bufferMinutes: 0,
    minTeamRestMinutes: 60,
    maxMatchesPerTeamPerDay: 1,
  });

  assert.equal(res.conflicts.length, 0);
  const s1 = res.assignments.find((a) => a.fixtureKey === 'S1')!;
  const s2 = res.assignments.find((a) => a.fixtureKey === 'S2')!;
  const f1 = res.assignments.find((a) => a.fixtureKey === 'F1')!;

  assert.equal(s1.date, '2026-12-26');
  assert.equal(s2.date, '2026-12-26');
  assert.equal(s1.time, '09:00');
  assert.equal(s2.time, '09:00');
  assert.notEqual(s1.venueId, s2.venueId);
  assert.notEqual(f1.date, '2026-12-26', 'Final must not be scheduled on the same day when max 1/day');
});

test('mandatory regression: without daily cap, final must not start before noon (12:00)', () => {
  const res = autoScheduleFixtures({
    fixtures: semiFixtures,
    venues,
    startDate: '2026-12-26',
    matchDurationMinutes: 120,
    bufferMinutes: 0,
    minTeamRestMinutes: 60,
    maxMatchesPerTeamPerDay: 2,
  });

  assert.equal(res.conflicts.length, 0);
  const f1 = res.assignments.find((a) => a.fixtureKey === 'F1')!;
  if (f1.date === '2026-12-26') {
    const startMin = hhmmToMinutes(f1.time)!;
    assert.ok(startMin >= 12 * 60, `Expected final >= 12:00, got ${f1.time}`);
  }
});

test('autoScheduleFixtures handles empty venues and invalid durations gracefully', () => {
  const noVenue = autoScheduleFixtures({
    fixtures: semiFixtures,
    venues: [],
    startDate: '2026-12-26',
    matchDurationMinutes: 120,
    bufferMinutes: 0,
    minTeamRestMinutes: 60,
    maxMatchesPerTeamPerDay: 1,
  });
  assert.equal(noVenue.assignments.length, 0);
  assert.equal(noVenue.conflicts.length, 3);
  assert.equal(noVenue.conflicts[0].code, 'NO_VENUE');

  const badDuration = autoScheduleFixtures({
    fixtures: semiFixtures,
    venues,
    startDate: '2026-12-26',
    matchDurationMinutes: 10,
    bufferMinutes: 0,
    minTeamRestMinutes: 60,
    maxMatchesPerTeamPerDay: 1,
  });
  assert.equal(badDuration.assignments.length, 0);
  assert.equal(badDuration.conflicts[0].code, 'UNSCHEDULABLE');
});

test('a manually booked three-hour game reserves its ground until noon',()=>{
  const plan=autoScheduleFixtures({
    fixtures:[semiFixtures[0]],venues:[venues[0]],startDate:'2027-01-10',
    matchDurationMinutes:60,bufferMinutes:0,minTeamRestMinutes:60,maxMatchesPerTeamPerDay:1,
    reserved:[{round:1,date:'2027-01-10',time:'09:00',durationMinutes:180,ground:'Ground A',teamIds:['t6','t7']}]
  });
  assert.equal(plan.assignments[0].time,'12:00');
});
