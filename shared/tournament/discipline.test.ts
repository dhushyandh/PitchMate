import test from 'node:test';
import assert from 'node:assert/strict';
import { createFixtureMatch, generateFixtures, tournamentView, type Tournament } from './index.ts';
import { append } from '../scoring-engine/index.ts';
import { applyDisciplineStatus, previewDisciplineImpact, reinstateTeam } from './discipline.ts';

function makeLeague(): Tournament {
  return {
    id: 'disc-cup',
    name: 'Discipline Cup',
    format: 'league-semis',
    teams: [
      { id: 't1', name: 'T1', players: ['P1', 'P2'] },
      { id: 't2', name: 'T2', players: ['P3', 'P4'] },
      { id: 't3', name: 'T3', players: ['P5', 'P6'] },
      { id: 't4', name: 'T4', players: ['P7', 'P8'] },
    ],
    overs: 2,
    playersPerSide: 2,
    ground: 'Oval',
    createdAt: '2026-12-25T10:00:00Z',
    phase: 'live',
    edits: {},
  };
}

test('discipline preview and application preserve history, append audit trail, and support reversal', () => {
  const t = makeLeague();
  const v = tournamentView(t, [], false);

  const preview = previewDisciplineImpact(t, v, {
    teamId: 't4',
    targetStatus: 'withdrawn',
    reason: 'Travel issue',
    policy: 'preserve-and-walkover',
  });
  assert.equal(preview.allowed, true);
  assert.equal(preview.futureWalkovers, 3);
  assert.equal(preview.affectsNRR, false);

  const applied = applyDisciplineStatus(t, v, {
    teamId: 't4',
    targetStatus: 'withdrawn',
    reason: 'Travel issue',
    policy: 'preserve-and-walkover',
  });
  assert.deepEqual(applied.tournament.excluded, ['t4']);
  assert.equal(applied.tournament.history?.at(-1)?.action, 'withdrawn · T4 (preserve-and-walkover)');

  // Reversal appends new audit entry rather than deleting previous record
  const vAfter = tournamentView(applied.tournament, [], false);
  const reinstated = reinstateTeam(applied.tournament, vAfter, 't4', 'Issue resolved');
  assert.deepEqual(reinstated.excluded, []);
  assert.equal(reinstated.history?.length, 2);
  assert.equal(reinstated.history?.at(-1)?.action, 'reinstate · T4');
});

test('discipline refuses short reasons and freezes completed tournaments', () => {
  const t = makeLeague();
  const v = tournamentView(t, [], false);
  assert.throws(
    () => applyDisciplineStatus(t, v, { teamId: 't1', targetStatus: 'disqualified', reason: 'no' }),
    /3–200/
  );

  const finishedView = { ...v, finished: true };
  const preview = previewDisciplineImpact(t, finishedView, {
    teamId: 't1',
    targetStatus: 'disqualified',
    reason: 'Late protest',
  });
  assert.equal(preview.allowed, false);
  assert.equal(preview.awardsFrozen, true);
  assert.throws(() =>
    applyDisciplineStatus(t, finishedView, {
      teamId: 't1',
      targetStatus: 'disqualified',
      reason: 'Late protest',
    })
  );
});

test('MANDATORY REGRESSION: Policy A preserves completed league results while Policy B excludes them from standings and NRR', () => {
  const t = makeLeague();
  const f0 = generateFixtures(t).find((f) => f.stage === 'league')!;
  let m = createFixtureMatch(t, [], f0.key, 0, '2026-12-25T10:00:00Z');
  const [batA, batB] = m.config.teams;
  m = append(m, { type: 'start', striker: batA.players[0], nonStriker: batA.players[1], bowler: batB.players[0] }, 's1', '2026-12-25T10:01:00Z');
  m = append(m, { type: 'delivery', runs: 6 }, 'b1', '2026-12-25T10:01:10Z');
  m = append(m, { type: 'delivery', runs: 6 }, 'b2', '2026-12-25T10:01:20Z');
  m = append(m, { type: 'delivery', runs: 0, dismissal: 'bowled' }, 'b3', '2026-12-25T10:01:30Z');
  m = append(m, { type: 'start', striker: batB.players[0], nonStriker: batB.players[1], bowler: batA.players[0] }, 's2', '2026-12-25T10:02:00Z');
  m = append(m, { type: 'delivery', runs: 6 }, 'c1', '2026-12-25T10:02:10Z');
  m = append(m, { type: 'delivery', runs: 0, dismissal: 'bowled' }, 'c2', '2026-12-25T10:02:20Z');

  const baseView = tournamentView(t, [m], false);
  const completedFixture = baseView.fixtures.find((f) => f.matchId === m.config.id)!;
  assert.equal(completedFixture.status, 'completed');

  // Policy A: preserve completed results & award future walkovers
  const appliedA = applyDisciplineStatus(t, baseView, {
    teamId: batA.id,
    targetStatus: 'disqualified',
    reason: 'Policy A test',
    policy: 'preserve-and-walkover',
  });
  const viewA = tournamentView(appliedA.tournament, [m], false);
  const winnerRowA = viewA.table.find((r) => r.team.id === batA.id)!;
  const oppRowA = viewA.table.find((r) => r.team.id === batB.id)!;
  assert.equal(winnerRowA.points, 2);
  assert.equal(oppRowA.played, 1);
  assert.equal(oppRowA.nrr, -3);

  // Policy B: exclude affected league results from standings & NRR while keeping historical scorecard
  const appliedB = applyDisciplineStatus(t, baseView, {
    teamId: batA.id,
    targetStatus: 'disqualified',
    reason: 'Policy B test',
    policy: 'exclude-from-standings',
  });
  const viewB = tournamentView(appliedB.tournament, [m], false);
  const winnerRowB = viewB.table.find((r) => r.team.id === batA.id)!;
  const oppRowB = viewB.table.find((r) => r.team.id === batB.id)!;
  assert.equal(winnerRowB.points, 0);
  assert.equal(winnerRowB.played, 0);
  assert.equal(oppRowB.played, 0);
  assert.equal(oppRowB.nrr, null);

  // Historical scorecard MUST remain intact under both policies
  const keptB = viewB.fixtures.find((f) => f.matchId === m.config.id)!;
  assert.equal(keptB.status, 'completed');
  assert.equal(keptB.score?.innings[0].runs, 12);
});
