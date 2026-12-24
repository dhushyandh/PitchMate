import test from 'node:test';
import assert from 'node:assert/strict';
import {
  append,
  derive,
  eligibleIncomingBatters,
  pendingSelection,
  type Match,
  type MatchConfig,
} from './index.ts';
import {localPlayerCareer} from './analytics.ts';
import {claimLocalPlayer, createLocalPlayer} from '../../frontend/src/lib/local-data.ts';

const baseConfig: MatchConfig = {
  id: 'smart-test-1',
  teams: [
    {id: 'team-a', name: 'Alpha XI', players: ['Arjun', 'Bala', 'Chandu', 'Dev', 'Eshwar']},
    {id: 'team-b', name: 'Beta XI', players: ['Vikram', 'Ravi', 'Suresh', 'Kiran']},
  ],
  overs: 2,
  playersPerSide: 5,
  battingFirst: 0,
  ground: 'Test Oval',
  createdAt: '2026-12-22T10:00:00.000Z',
};

const AT = '2026-12-22T10:05:00.000Z';

test('pendingSelection drives batter, bowler, and sequential final-ball wicket states', () => {
  let m: Match = {config: baseConfig, events: []};
  assert.equal(pendingSelection(derive(m)), null);

  m = append(m, {type: 'start', striker: 'Arjun', nonStriker: 'Bala', bowler: 'Vikram'}, 'e1', AT);
  assert.equal(pendingSelection(derive(m)), null);

  // 5 legal balls + a wide must NOT complete the over
  for (let i = 0; i < 4; i++) {
    m = append(m, {type: 'delivery', runs: 0}, `b${i}`, AT);
  }
  m = append(m, {type: 'delivery', runs: 0, extra: 'wide'}, 'w1', AT);
  assert.equal(pendingSelection(derive(m)), null);
  m = append(m, {type: 'delivery', runs: 0}, 'b4', AT);
  assert.equal(pendingSelection(derive(m)), null);

  // Wicket on 6th legal delivery requires BOTH batter and bowler sequentially
  m = append(m, {type: 'delivery', runs: 0, dismissal: 'bowled'}, 'b5-wkt', AT);
  assert.equal(pendingSelection(derive(m)), 'batter-and-bowler');

  // Selecting batter advances cleanly to bowler only
  m = append(m, {type: 'new-batter', name: 'Chandu'}, 'nb1', AT);
  assert.equal(pendingSelection(derive(m)), 'bowler');

  // Selecting bowler clears pending selection
  m = append(m, {type: 'new-bowler', name: 'Ravi'}, 'bw1', AT);
  assert.equal(pendingSelection(derive(m)), null);
});

test('retired hurt batter can return after a wicket and keeps earlier runs without adding a wicket', () => {
  let m: Match = {config: baseConfig, events: []};
  m = append(m, {type: 'start', striker: 'Arjun', nonStriker: 'Bala', bowler: 'Vikram'}, 'e1', AT);
  m = append(m, {type: 'delivery', runs: 4}, 'e2', AT);
  m = append(m, {type: 'delivery', runs: 2}, 'e3', AT);

  // Retire Arjun hurt and bring in Chandu (0 wickets lost!)
  m = append(m, {type: 'retire-batter', outBatter: 'striker', name: 'Chandu'}, 'e4', AT);
  let st = derive(m);
  let inn = st.innings[0];
  assert.equal(inn.wickets, 0);
  assert.equal(inn.batters.find(b => b.name === 'Arjun')?.retiredHurt, true);
  assert.equal(inn.batters.find(b => b.name === 'Arjun')?.runs, 6);

  // eligibleIncomingBatters puts Arjun first as returning
  const eligible = eligibleIncomingBatters(inn, baseConfig.teams[0].players);
  assert.equal(eligible[0]?.name, 'Arjun');
  assert.equal(eligible[0]?.returning, true);

  // Chandu gets out; Arjun returns
  m = append(m, {type: 'delivery', runs: 0, dismissal: 'caught'}, 'e5', AT);
  m = append(m, {type: 'new-batter', name: 'Arjun'}, 'e6', AT);
  st = derive(m);
  inn = st.innings[0];
  assert.equal(inn.batters.filter(b => b.name === 'Arjun').length, 1);
  assert.equal(inn.batters.find(b => b.name === 'Arjun')?.retiredHurt, undefined);
  assert.equal(inn.batters.find(b => b.name === 'Arjun')?.runs, 6);
  assert.equal(inn.batters.find(b => b.name === 'Arjun')?.balls, 2);
});

test('mid-over bowler change keeps figures and hands remaining balls to replacement', () => {
  let m: Match = {config: baseConfig, events: []};
  m = append(m, {type: 'start', striker: 'Arjun', nonStriker: 'Bala', bowler: 'Vikram'}, 'e1', AT);
  m = append(m, {type: 'delivery', runs: 1}, 'e2', AT);
  m = append(m, {type: 'delivery', runs: 4}, 'e3', AT);
  m = append(m, {type: 'change-bowler', name: 'Ravi'}, 'e4', AT);
  m = append(m, {type: 'delivery', runs: 0}, 'e5', AT);
  const inn = derive(m).innings[0];
  assert.equal(inn.bowler, 'Ravi');
  assert.equal(inn.bowlers.find(b => b.name === 'Vikram')?.runs, 5);
  assert.equal(inn.bowlers.find(b => b.name === 'Vikram')?.balls, 2);
  assert.equal(inn.bowlers.find(b => b.name === 'Ravi')?.balls, 1);
});

test('localPlayerCareer calculates averages, maidens, best bowling, hauls, and team stats', () => {
  let m: Match = {
    config: {...baseConfig, overs: 1, playersPerSide: 4},
    events: [],
  };
  // Innings 1: Alpha scores 60 (Arjun 50 not out, maiden not applicable)
  m = append(m, {type: 'start', striker: 'Arjun', nonStriker: 'Bala', bowler: 'Vikram'}, '1', AT);
  for (let i = 0; i < 5; i++) m = append(m, {type: 'delivery', runs: 6}, `s${i}`, AT);
  m = append(m, {type: 'delivery', runs: 4}, 's5', AT);
  // Innings 2: Beta bowled all out for 0 (Arjun takes 3 wickets in a maiden over!)
  m = append(m, {type: 'start', striker: 'Vikram', nonStriker: 'Ravi', bowler: 'Arjun'}, '2', AT);
  m = append(m, {type: 'delivery', runs: 0, dismissal: 'bowled'}, 'w1', AT);
  m = append(m, {type: 'new-batter', name: 'Suresh'}, 'nb1', AT);
  m = append(m, {type: 'delivery', runs: 0, dismissal: 'lbw'}, 'w2', AT);
  m = append(m, {type: 'new-batter', name: 'Kiran'}, 'nb2', AT);
  m = append(m, {type: 'delivery', runs: 0, dismissal: 'bowled'}, 'w3', AT);

  const career = localPlayerCareer([m], 'Arjun');
  assert.equal(career.matches, 1);
  assert.equal(career.wins, 1);
  assert.equal(career.runs, 34);
  assert.equal(career.notOuts, 1);
  assert.equal(career.average, null); // not out, 0 dismissals
  assert.equal(career.wickets, 3);
  assert.equal(career.threeWickets, 1);
  assert.equal(career.bestBowling?.wickets, 3);
  assert.equal(career.bestBowling?.runs, 0);
  assert.equal(career.teamStats.length, 1);
  assert.equal(career.teamStats[0]?.teamName, 'Alpha XI');
});

test('local player directory enforces UUIDs, duplicate protection, and claim locking', () => {
  const first = createLocalPlayer([], {name: 'Arjun', teamId: 'team-a', role: 'Batter'});
  assert.ok(first.player.id.length >= 32);

  // Duplicate in same team blocked by default
  assert.throws(() => createLocalPlayer(first.list, {name: 'arjun', teamId: 'team-a'}));

  // Explicit same-name different player gets a separate UUID (never auto-merged)
  const second = createLocalPlayer(first.list, {name: 'Arjun', teamId: 'team-a', allowSameName: true});
  assert.notEqual(second.player.id, first.player.id);

  // Claiming locks profile to authenticated user ID
  const claimed = claimLocalPlayer(second.list, first.player.id, 'user-111');
  assert.equal(claimed.player.claimedByUserId, 'user-111');
  assert.throws(() => claimLocalPlayer(claimed.list, first.player.id, 'user-222'));
});

test('wide+0 shows Wd, wide+1 shows 1Wd, and change-bowler rejects previous over bowler', () => {
  let m: Match = {
    config: {
      id: 'logic-fix',
      teams: [
        { id: 't1', name: 'Batters', players: ['A', 'B', 'C'] },
        { id: 't2', name: 'Bowlers', players: ['Bowler1', 'Bowler2', 'Bowler3'] },
      ],
      overs: 2,
      playersPerSide: 3,
      battingFirst: 0,
      ground: '',
      createdAt: '2026-12-24T00:00:00Z',
    },
    events: [],
  };
  let seq = 1;
  const push = (cmd: Parameters<typeof append>[1]) => { m = append(m, cmd, String(seq++), '2026-12-24T00:00:00Z'); };
  push({ type: 'start', striker: 'A', nonStriker: 'B', bowler: 'Bowler1' });
  push({ type: 'delivery', runs: 0, extra: 'wide' });
  push({ type: 'delivery', runs: 1, extra: 'wide' });
  push({ type: 'delivery', runs: 0, extra: 'no-ball' });
  push({ type: 'delivery', runs: 1, extra: 'no-ball' });
  const over1 = derive(m).innings[0];
  assert.equal(over1.runs, 6);
  assert.deepEqual(over1.deliveries, ['Wd', '1Wd', 'Nb', '1Nb']);

  for (let b = 0; b < 6; b++) push({ type: 'delivery', runs: 0 });
  push({ type: 'new-bowler', name: 'Bowler2' });
  assert.throws(() => append(m, { type: 'change-bowler', name: 'Bowler1' }, String(seq++), '2026-12-24T00:00:00Z'), /consecutive overs/);
  push({ type: 'change-bowler', name: 'Bowler3' });
  assert.equal(derive(m).innings[0].bowler, 'Bowler3');
});
