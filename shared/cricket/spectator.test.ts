import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deliveryCommentary,
  derivePartnerships,
  formatTeamSummary,
  isActiveSpectatorPhase,
} from './spectator.ts';
import type { DeliveryRecord, Innings, ScoreState } from '../scoring-engine/index.ts';

const rec = (overrides: Partial<DeliveryRecord>): DeliveryRecord => ({
  number: 1,
  over: 0,
  ball: 1,
  legal: true,
  label: '1',
  batter: 'Arjun',
  nonStriker: 'Vikram',
  bowler: 'Karthik',
  runs: 1,
  batRuns: 1,
  totalAfter: 1,
  wicketsAfter: 0,
  ballsAfter: 1,
  ...overrides,
});

test('derivePartnerships groups runs and legal balls and splits on wickets', () => {
  const innings: Innings = {
    batting: 0,
    runs: 15,
    wickets: 1,
    balls: 4,
    extras: { wide: 1, 'no-ball': 0, bye: 0, 'leg-bye': 0 },
    batters: [],
    bowlers: [],
    striker: 'Rohan',
    nonStriker: 'Vikram',
    bowler: 'Karthik',
    lastBowler: null,
    deliveries: [],
    history: [
      rec({ number: 1, ball: 1, runs: 4, batRuns: 4, totalAfter: 4, ballsAfter: 1 }),
      rec({ number: 2, ball: 2, runs: 1, batRuns: 0, extra: 'wide', legal: false, label: 'Wd', totalAfter: 5, ballsAfter: 1 }),
      rec({ number: 3, ball: 2, runs: 0, batRuns: 0, dismissal: 'bowled', outBatterName: 'Arjun', totalAfter: 5, wicketsAfter: 1, ballsAfter: 2 }),
      rec({ number: 4, ball: 3, batter: 'Rohan', nonStriker: 'Vikram', runs: 6, batRuns: 6, totalAfter: 11, wicketsAfter: 1, ballsAfter: 3 }),
      rec({ number: 5, ball: 4, batter: 'Vikram', nonStriker: 'Rohan', runs: 4, batRuns: 4, totalAfter: 15, wicketsAfter: 1, ballsAfter: 4 }),
    ],
    ended: false,
  };

  const parts = derivePartnerships(innings);
  assert.equal(parts.length, 2);
  assert.deepEqual(parts[0], { batterA: 'Arjun', batterB: 'Vikram', runs: 5, balls: 2, current: false });
  assert.deepEqual(parts[1], { batterA: 'Rohan', batterB: 'Vikram', runs: 10, balls: 2, current: true });
});

test('derivePartnerships returns empty array when no delivery history exists', () => {
  const empty: Innings = {
    batting: 0,
    runs: 0,
    wickets: 0,
    balls: 0,
    extras: { wide: 0, 'no-ball': 0, bye: 0, 'leg-bye': 0 },
    batters: [],
    bowlers: [],
    striker: null,
    nonStriker: null,
    bowler: null,
    lastBowler: null,
    deliveries: [],
    history: [],
    ended: false,
  };
  assert.deepEqual(derivePartnerships(empty), []);
});

test('deliveryCommentary formats wickets, boundaries, extras and dots', () => {
  assert.match(deliveryCommentary(rec({ dismissal: 'run-out', outBatterName: 'Vikram' })), /WICKET!.*Vikram \(run out\)/);
  assert.match(deliveryCommentary(rec({ batRuns: 6, runs: 6 })), /SIX!/);
  assert.match(deliveryCommentary(rec({ batRuns: 4, runs: 4 })), /FOUR!/);
  assert.match(deliveryCommentary(rec({ extra: 'wide', runs: 1, batRuns: 0, legal: false })), /WIDE$/);
  assert.match(deliveryCommentary(rec({ extra: 'no-ball', runs: 2, batRuns: 1, legal: false })), /NO BALL \+ 1/);
  assert.match(deliveryCommentary(rec({ runs: 0, batRuns: 0 })), /dot ball/);
});

test('formatTeamSummary and isActiveSpectatorPhase behave strictly', () => {
  const score: ScoreState = {
    phase: 'scoring',
    batting: 0,
    innings: [
      {
        batting: 0,
        runs: 42,
        wickets: 2,
        balls: 19,
        extras: { wide: 0, 'no-ball': 0, bye: 0, 'leg-bye': 0 },
        batters: [],
        bowlers: [],
        striker: null,
        nonStriker: null,
        bowler: null,
        lastBowler: null,
        deliveries: [],
        history: [],
        ended: false,
      },
    ],
  };
  assert.deepEqual(formatTeamSummary('OMR Warriors', score, 0), {
    name: 'OMR Warriors',
    score: '42/2',
    overs: '3.1',
  });
  assert.deepEqual(formatTeamSummary('Adyar Strikers', score, 1), {
    name: 'Adyar Strikers',
    score: null,
    overs: null,
  });
  assert.equal(isActiveSpectatorPhase('scoring'), true);
  assert.equal(isActiveSpectatorPhase('innings-break'), true);
  assert.equal(isActiveSpectatorPhase('setup'), false);
  assert.equal(isActiveSpectatorPhase('completed'), false);
});
