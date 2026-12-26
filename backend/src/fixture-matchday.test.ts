import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './app.ts';
import type { MatchRepository } from './collaboration.ts';
import type { Change, LiveMeta, LiveRepository, SlotRow } from './live-tournament.ts';
import type { LiveListItem } from '../../shared/live-tournament/types.ts';
import type { Tournament } from '../../shared/tournament/index.ts';

function setup() {
  const metas = new Map<string, LiveMeta>();
  const slots = new Map<string, SlotRow[]>();
  const copy = <T>(x: T): T => structuredClone(x);
  const liveRepo: LiveRepository = {
    async meta(id) { return metas.has(id) ? copy(metas.get(id)!) : null; },
    async bundle(id) { const m = metas.get(id); return m ? copy({ meta: m, slots: slots.get(id)!.map(({ match, ...r }) => { void match; return r; }) }) : null; },
    async slot(id, k) { const s = slots.get(id)?.find((x) => x.key === k); return s ? copy(s) : null; },
    async list(user, offset) {
      return [...metas.values()].filter((m) => m.owner_id === user || slots.get(m.id)?.some((s) => s.scorer_id === user)).slice(offset, offset + 50).map((m): LiveListItem => ({ id: m.id, sourceId: m.source_id, name: m.tournament.name, format: m.tournament.format, squadCount: m.tournament.teams.length, public: m.published, role: m.owner_id === user ? 'owner' : 'scorer' }));
    },
    async findSource() { return null; },
    async create(meta, rows) { metas.set(meta.id, copy(meta)); slots.set(meta.id, copy(rows)); return true; },
    async change(c: Change) {
      const m = metas.get(c.id);
      if (!m || m.revision !== c.revision) return false;
      if (c.slot) {
        const rows = slots.get(c.id)!;
        const n = rows.findIndex((s) => s.key === c.key && s.version === c.version);
        if (n < 0) return false;
        rows[n] = copy({ ...c.slot, version: rows[n].version + 1 });
      }
      if (c.bump) { m.revision++; if (c.tournament) m.tournament = copy(c.tournament); if (c.published !== undefined) m.published = c.published; }
      return true;
    },
  };
  const matchRepo: MatchRepository = { async get() { return null; }, async list() { return []; }, async create() { return false; }, async save() { return false; } };
  const app = buildApp({ repo: matchRepo, liveRepo, authenticate: async (t) => (['org', 'scorer1', 'scorer2'].includes(t) ? t : null), pepper: 'p'.repeat(32) });
  return { app };
}

const auth = (u: string) => ({ Authorization: 'Bearer ' + u });
const cup: Tournament = {
  id: 'cup-md',
  name: 'Match Day Cup',
  format: 'league',
  teams: [
    { id: 't1', name: 'Team 1', players: ['P1', 'P2'] },
    { id: 't2', name: 'Team 2', players: ['Q1', 'Q2'] },
    { id: 't3', name: 'Team 3', players: ['R1', 'R2'] },
  ],
  overs: 1,
  playersPerSide: 2,
  ground: 'Oval',
  createdAt: '2026-12-25T10:00:00Z',
  edits: {},
};

test('fixture scorer invite is single-use, fixture-scoped, and grants no admin permissions', async () => {
  const { app } = setup();
  const pub = await request(app).post('/api/v1/live-tournaments').set(auth('org')).send({ tournament: cup, matches: [], listed: true });
  assert.equal(pub.status, 201);
  const tid = pub.body.id as string;
  const [f1, f2] = pub.body.fixtures as { key: string; version: number }[];

  const inv = await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/invite`).set(auth('org'));
  assert.equal(inv.status, 200);

  // scorer1 redeems; second redemption by scorer2 rejected
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/join`).set(auth('scorer1')).send({ code: inv.body.code })).status, 200);
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/join`).set(auth('scorer2')).send({ code: inv.body.code })).status, 404);

  // scorer1 has NO admin rights and CANNOT start another fixture
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/visibility`).set(auth('scorer1')).send({ revision: pub.body.revision, published: false })).status, 403);
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/invite`).set(auth('scorer1'))).status, 403);
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/revoke`).set(auth('scorer1'))).status, 403);
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f2.key}/start`).set(auth('scorer1')).send({ version: f2.version, battingFirst: 0 })).status, 403);

  // Duplicate start is idempotent
  const cur = await request(app).get(`/api/v1/live-tournaments/${tid}`).set(auth('scorer1'));
  assert.equal(cur.body.role, 'scorer');
  assert.deepEqual(cur.body.fixtures.map((f: {key:string}) => f.key), [f1.key]);
  assert.equal(cur.body.fixtures[0].assignedToMe, true);
  assert.equal(cur.body.tournament.entries, undefined);
  assert.equal(cur.body.tournament.history, undefined);
  assert.equal(cur.body.tournament.teams.length, 2);
  assert.deepEqual(cur.body.table, []);
  for (const account of ['scorer1', 'scorer2']) {
    await request(app).post(`/api/v1/live-tournaments/${tid}/manage`).set(auth(account))
      .send({kind:'pause',revision:0,reason:'Rain'}).expect(403);
  }
  await request(app).get(`/api/v1/live-tournaments/${tid}`).set(auth('scorer2')).expect(404);
  const audience = await request(app).get(`/api/v1/public/tournaments/${tid}`).set(auth('scorer2')).expect(200);
  assert.equal(audience.body.fixtures.length, pub.body.fixtures.length);
  assert.equal(audience.body.tournament, undefined);
  assert.equal(audience.body.role, undefined);
  assert.equal(audience.body.fixtures[0].canScore, undefined);
  const fv = cur.body.fixtures.find((x: { key: string }) => x.key === f1.key).version;
  const st1 = await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/start`).set(auth('scorer1')).send({ version: fv, battingFirst: 0 });
  const st2 = await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/start`).set(auth('scorer1')).send({ version: fv, battingFirst: 0 });
  assert.equal(st1.status, 200);
  assert.equal(st2.status, 200);
  assert.equal(st1.body.match.config.id, st2.body.match.config.id);

  // Organizer revokes -> scorer1 immediately loses access
  assert.equal((await request(app).post(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/revoke`).set(auth('org')).send({})).status, 200);
  assert.equal((await request(app).get(`/api/v1/live-tournaments/${tid}/fixtures/${f1.key}/match`).set(auth('scorer1'))).status, 404);
});
