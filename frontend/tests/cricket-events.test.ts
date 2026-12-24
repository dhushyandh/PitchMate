import { test } from 'node:test';
import assert from 'node:assert/strict';
import { append, derive, type Match, type Command } from '../../shared/scoring-engine/index.ts';
import { cricketEvent } from '../src/lib/cricket-events.ts';

function score(commands: Command[]) {
  let m: Match = {
    config: {
      id: 'demo',
      teams: [
        { id: 'a', name: 'Kings', players: [] },
        { id: 'b', name: 'Royals', players: [] },
      ],
      battingFirst: 0,
      ground: '',
      overs: 10,
      playersPerSide: 11,
      createdAt: '2026-12-23',
    },
    events: [],
  };
  const add = (command: Command) => {
    m = append(m, command, String(m.events.length + 1), '2026-12-23');
  };
  add({ type: 'start', striker: 'Arun', nonStriker: 'Jai', bowler: 'Hari' });
  for (const command of commands) add(command);
  return cricketEvent(commands.at(-1)!, derive(m).innings[0]);
}
const ball = (runs: number): Command => ({ type: 'delivery', runs });
test('boundaries use bat runs, changes of strike never replay a boundary', () => {
  assert.equal(score([ball(4)]), 'four');
  assert.equal(score([ball(6)]), 'six');
  assert.equal(score([ball(6), { type: 'swap' }]), undefined);
  assert.equal(score([{ type: 'delivery', runs: 4, extra: 'bye' }]), undefined);
  assert.equal(score([{ type: 'delivery', runs: 0, dismissal: 'bowled' }]), 'wicket');
  assert.equal(score(Array(6).fill(ball(0))), 'over');
});
test('crossing a milestone takes precedence and only fires once', () => {
  const run = (runs: number): Command => ({ type: 'delivery', runs, extra: 'no-ball' });
  const fifty = [...Array(8).fill(run(6)), run(4)];
  assert.equal(score(fifty), 'fifty');
  assert.equal(score([...fifty, run(6)]), 'six');
  assert.equal(score([...fifty, ...Array(8).fill(run(6))]), 'century');
});
test('bowling milestones exclude run-outs and count credited wickets', () => {
  const wicket: Command = { type: 'delivery', runs: 0, dismissal: 'bowled' };
  const commands: Command[] = [];
  for (let n = 1; n <= 5; n++) {
    commands.push(wicket);
    assert.equal(score(commands), n === 3 ? 'three-wickets' : n === 5 ? 'five-wickets' : 'wicket');
    commands.push({ type: 'new-batter', name: 'New ' + n });
    if (n === 3)
      assert.equal(score([...commands, { type: 'delivery', runs: 0, dismissal: 'run-out' }]), 'wicket');
  }
});
