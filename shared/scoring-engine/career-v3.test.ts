import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareCareerSummaries,
  deduplicatePerformances,
  filterPerformances,
  summarizeCareerV3,
} from './career-v3.ts';
import type { Performance } from '../cricket/types.ts';

const perf = (overrides: Partial<Performance>): Performance => ({
  matchId: 'm1',
  team: 'Tigers',
  opponent: 'Lions',
  date: '2026-12-20T10:00:00Z',
  result: 'Won',
  runs: 30,
  balls: 20,
  wickets: 1,
  bowledBalls: 12,
  conceded: 10,
  fours: 3,
  sixes: 1,
  batted: true,
  bowled: true,
  ...overrides,
});

test('deduplicatePerformances prevents double counting and prefers verified cloud record', () => {
  const local = [perf({ matchId: 'shared-1', runs: 25 }), perf({ matchId: 'local-1', runs: 40 })];
  const verified = [perf({ matchId: 'shared-1', runs: 28 })];
  const merged = deduplicatePerformances(local, verified);
  assert.equal(merged.length, 2);
  const shared = merged.find((p) => p.matchId === 'shared-1')!;
  assert.equal(shared.source, 'verified');
  assert.equal(shared.runs, 28);
});

test('summarizeCareerV3 handles zero balls, zero wickets, and all-not-out innings without NaN/Infinity', () => {
  const s = summarizeCareerV3([
    { ...perf({ matchId: 'm1', runs: 15, balls: 0, wickets: 0, bowledBalls: 0, conceded: 0, fours: 0, sixes: 0 }), source: 'local', notOut: true },
  ]);
  assert.equal(s.battingAvg, null);
  assert.equal(s.strikeRate, null);
  assert.equal(s.bowlingAvg, null);
  assert.equal(s.economy, null);
  assert.equal(s.bowlingSR, null);
  assert.equal(s.notOuts, 1);
});

test('filterPerformances and compareCareerSummaries compute accurate stats and leaders', () => {
  const merged = deduplicatePerformances(
    [perf({ matchId: 'l1', team: 'Tigers', date: '2026-12-01T10:00:00Z', runs: 50, balls: 25, fours: 5, sixes: 3, wickets: 2 })],
    [perf({ matchId: 'v1', team: 'Warriors', date: '2026-12-22T10:00:00Z', runs: 10, balls: 10, fours: 1, sixes: 0, wickets: 0, bowledBalls: 6, conceded: 12 })]
  );

  const verifiedOnly = filterPerformances(merged, { source: 'verified' });
  assert.equal(verifiedOnly.length, 1);
  assert.equal(verifiedOnly[0].matchId, 'v1');

  const sa = summarizeCareerV3(filterPerformances(merged, { team: 'Tigers' }));
  const sb = summarizeCareerV3(filterPerformances(merged, { team: 'Warriors' }));
  const rows = compareCareerSummaries(sa, sb);
  assert.equal(rows.find((r) => r.label === 'Runs')?.leader, 'a');
  assert.equal(rows.find((r) => r.label === 'Economy')?.leader, 'a');
});
