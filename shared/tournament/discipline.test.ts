import test from 'node:test';
import assert from 'node:assert/strict';
import { tournamentView, type Tournament } from './index.ts';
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
