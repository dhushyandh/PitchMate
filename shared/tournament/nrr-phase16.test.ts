import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNRR, DEFAULT_POINTS, nrrLegalBalls } from './nrr.ts';

test('calculateNRR uses exact legal balls (never decimal overs) and handles all-out quota', () => {
  // Team A scores 100 in 10.0 ov (60 balls); Team B scores 80 all out in 8.2 ov (50 balls -> full 60 quota)
  const bBalls = nrrLegalBalls(50, 10, true);
  assert.equal(bBalls, 60);
  const teamA = calculateNRR({ runsFor: 100, ballsFaced: 60, runsAgainst: 80, ballsBowled: bBalls });
  const teamB = calculateNRR({ runsFor: 80, ballsFaced: bBalls, runsAgainst: 100, ballsBowled: 60 });
  assert.equal(teamA, 2);
  assert.equal(teamB, -2);
});

test('calculateNRR handles successful chase with actual legal balls and decimal-over trap', () => {
  // 10.3 overs = 63 legal balls (NOT 10.3!)
  const chasedBalls = nrrLegalBalls(63, 20, false);
  assert.equal(chasedBalls, 63);
  const nrr = calculateNRR({ runsFor: 126, ballsFaced: 63, runsAgainst: 120, ballsBowled: 120 });
  // For rate = 126*6/63 = 12.000; Against rate = 120*6/120 = 6.000 -> NRR = +6.000
  assert.equal(nrr, 6);
});

test('calculateNRR applies penalty runs and returns null on zero balls', () => {
  assert.equal(calculateNRR({ runsFor: 50, ballsFaced: 0, runsAgainst: 40, ballsBowled: 60 }), null);
  assert.equal(calculateNRR({ runsFor: 50, ballsFaced: 60, runsAgainst: 40, ballsBowled: 0 }), null);
  const withPenalty = calculateNRR({
    runsFor: 100,
    ballsFaced: 60,
    runsAgainst: 100,
    ballsBowled: 60,
    penaltyRunsFor: 5,
  });
  assert.equal(withPenalty, 0.5);
  assert.deepEqual(DEFAULT_POINTS, {
    win: 2,
    loss: 0,
    tie: 1,
    noResult: 1,
    walkoverWin: 2,
    walkoverLoss: 0,
  });
});
