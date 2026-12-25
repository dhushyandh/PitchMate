import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './app.ts';
import type { MatchRepository, Row } from './collaboration.ts';

function memory() {
  const rows = new Map<string, Row>();
  const copy = <T>(x: T): T => structuredClone(x);
  const repo: MatchRepository = {
    async get(id) {
      return rows.has(id) ? copy(rows.get(id)!) : null;
    },
    async list(user) {
      return [...rows.values()]
        .filter((r) => r.representative_a_id === user || r.representative_b_id === user)
        .map(copy);
    },
    async create(row) {
      if (rows.has(row.id)) return false;
      rows.set(row.id, copy(row));
      return true;
    },
    async save(row, expectedVersion) {
      const cur = rows.get(row.id);
      if (!cur || cur.version !== expectedVersion) return false;
      rows.set(row.id, copy(row));
      return true;
    },
  };
  const app = buildApp({
    repo,
    authenticate: async (token) => (['owner', 'repB', 'outsider'].includes(token) ? token : null),
    pepper: 'p'.repeat(32),
  });
  return { app, rows };
}

const auth = (u: string) => ({ Authorization: 'Bearer ' + u });
const matchConfig = (id: string) => ({
  id,
  teams: [
    { id: 'a', name: 'Tigers', players: ['A1', 'A2', 'A3'] },
    { id: 'b', name: 'Lions', players: ['B1', 'B2', 'B3'] },
  ],
  overs: 2,
  playersPerSide: 3,
  battingFirst: 0 as const,
  ground: 'Oval',
  createdAt: '2026-12-25T10:00:00Z',
});

async function createAndJoin(app: ReturnType<typeof buildApp>, id: string) {
  const created = await request(app)
    .post('/api/v1/matches')
    .set(auth('owner'))
    .send({ config: matchConfig(id), representativeSide: 0 });
  assert.equal(created.status, 201);
  const inv = await request(app)
    .post(`/api/v1/matches/${id}/invitations`)
    .set(auth('owner'))
    .send({ kind: 'representative', expectedVersion: created.body.version });
  assert.equal(inv.status, 201);
  const joined = await request(app)
    .post(`/api/v1/matches/${id}/join`)
    .set(auth('repB'))
    .send({ credential: inv.body.pin });
  assert.equal(joined.status, 200);
  return joined.body;
}

test('transfer request accept/decline bumps epoch and rejects stale scorer writes', async () => {
  const { app } = memory();
  const s0 = await createAndJoin(app, 'm-transfer');

  // Start match as owner (battingFirst: 0)
  const started = await request(app)
    .post('/api/v1/matches/m-transfer/events')
    .set(auth('owner'))
    .send({
      eventId: 'ev-start',
      expectedVersion: s0.version,
      scoringEpoch: s0.scoringEpoch,
      command: { type: 'start', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
    });
  assert.equal(started.status, 200);

  // Outsider cannot request access
  assert.equal(
    (
      await request(app)
        .post('/api/v1/matches/m-transfer/authority/request')
        .set(auth('outsider'))
        .send({ expectedVersion: started.body.version, scoringEpoch: started.body.scoringEpoch, reason: 'spy' })
    ).status,
    404
  );

  // Owner transfers to repB; repB declines first
  const t1 = await request(app)
    .post('/api/v1/matches/m-transfer/authority/transfer')
    .set(auth('owner'))
    .send({ expectedVersion: started.body.version, scoringEpoch: started.body.scoringEpoch, reason: 'Battery low' });
  assert.equal(t1.status, 200);
  const d1 = await request(app)
    .post('/api/v1/matches/m-transfer/authority/respond')
    .set(auth('repB'))
    .send({ expectedVersion: t1.body.version, scoringEpoch: t1.body.scoringEpoch, accept: false });
  assert.equal(d1.status, 200);
  assert.equal(d1.body.access.pendingTransfer, null);
  assert.equal(d1.body.scoringEpoch, started.body.scoringEpoch);

  // Owner transfers again; repB accepts
  const t2 = await request(app)
    .post('/api/v1/matches/m-transfer/authority/transfer')
    .set(auth('owner'))
    .send({ expectedVersion: d1.body.version, scoringEpoch: d1.body.scoringEpoch, reason: 'Low battery' });
  const a2 = await request(app)
    .post('/api/v1/matches/m-transfer/authority/respond')
    .set(auth('repB'))
    .send({ expectedVersion: t2.body.version, scoringEpoch: t2.body.scoringEpoch, accept: true });
  assert.equal(a2.status, 200);
  assert.equal(a2.body.access.role, 'active-scorer');
  assert.equal(a2.body.scoringEpoch, t2.body.scoringEpoch + 1);

  // Old scorer (owner) submission using old OR new epoch is rejected
  const stale = await request(app)
    .post('/api/v1/matches/m-transfer/events')
    .set(auth('owner'))
    .send({
      eventId: 'ev-stale',
      expectedVersion: a2.body.version,
      scoringEpoch: t2.body.scoringEpoch,
      command: { type: 'delivery', runs: 4 },
    });
  assert.equal(stale.status, 403);
});

test('emergency takeover requires acknowledgement, logs reason, bumps epoch and blocks old scorer', async () => {
  const { app } = memory();
  const s0 = await createAndJoin(app, 'm-takeover');

  // Unacknowledged takeover rejected
  const unack = await request(app)
    .post('/api/v1/matches/m-takeover/authority/takeover')
    .set(auth('repB'))
    .send({
      expectedVersion: s0.version,
      scoringEpoch: s0.scoringEpoch,
      reason: 'Phone died',
      acknowledged: false,
    });
  assert.equal(unack.status, 400);

  // Acknowledged emergency takeover succeeds and logs entry
  const took = await request(app)
    .post('/api/v1/matches/m-takeover/authority/takeover')
    .set(auth('repB'))
    .send({
      expectedVersion: s0.version,
      scoringEpoch: s0.scoringEpoch,
      reason: 'Owner phone battery died',
      acknowledged: true,
    });
  assert.equal(took.status, 200);
  assert.equal(took.body.access.role, 'active-scorer');
  assert.equal(took.body.scoringEpoch, s0.scoringEpoch + 1);
  assert.equal(took.body.access.handoverLog.at(-1).action, 'emergency-takeover');
  assert.equal(took.body.access.handoverLog.at(-1).reason, 'Owner phone battery died');

  // Concurrent/late write from old scorer rejected
  const late = await request(app)
    .post('/api/v1/matches/m-takeover/events')
    .set(auth('owner'))
    .send({
      eventId: 'ev-late',
      expectedVersion: took.body.version,
      scoringEpoch: s0.scoringEpoch,
      command: { type: 'start', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
    });
  assert.equal(late.status, 403);
});

test('revoke invite, replace representative, and leave match enforce authority rules', async () => {
  const { app } = memory();
  const created = await request(app)
    .post('/api/v1/matches')
    .set(auth('owner'))
    .send({ config: matchConfig('m-ops'), representativeSide: 0 });

  // Owner alone cannot leave
  assert.equal(
    (
      await request(app)
        .post('/api/v1/matches/m-ops/authority/leave')
        .set(auth('owner'))
        .send({ expectedVersion: created.body.version, scoringEpoch: created.body.scoringEpoch, reason: 'exit' })
    ).status,
    409
  );

  // Create and immediately revoke invite -> cannot redeem
  const inv = await request(app)
    .post('/api/v1/matches/m-ops/invitations')
    .set(auth('owner'))
    .send({ kind: 'representative', expectedVersion: created.body.version });
  const rev = await request(app)
    .post('/api/v1/matches/m-ops/invitations/revoke')
    .set(auth('owner'))
    .send({ kind: 'representative', expectedVersion: inv.body.version });
  assert.equal(rev.status, 200);
  assert.equal(
    (await request(app).post('/api/v1/matches/m-ops/join').set(auth('repB')).send({ credential: inv.body.pin })).status,
    403
  );

  // Re-invite, join, then replace representative
  const inv2 = await request(app)
    .post('/api/v1/matches/m-ops/invitations')
    .set(auth('owner'))
    .send({ kind: 'representative', expectedVersion: rev.body.version });
  const joined = await request(app)
    .post('/api/v1/matches/m-ops/join')
    .set(auth('repB'))
    .send({ credential: inv2.body.pin });
  assert.equal(joined.status, 200);

  const replaced = await request(app)
    .post('/api/v1/matches/m-ops/authority/replace')
    .set(auth('owner'))
    .send({ side: 1, expectedVersion: joined.body.version, scoringEpoch: joined.body.scoringEpoch, reason: 'No longer at ground' });
  assert.equal(replaced.status, 200);
  assert.equal(replaced.body.access.representativeBConnected, false);

  // Removed rep cannot read match anymore
  assert.equal((await request(app).get('/api/v1/matches/m-ops').set(auth('repB'))).status, 404);
});
