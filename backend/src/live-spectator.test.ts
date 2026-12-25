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

  const repo: LiveRepository = {
    async meta(id) {
      return metas.has(id) ? copy(metas.get(id)!) : null;
    },
    async bundle(id) {
      const meta = metas.get(id);
      return meta
        ? copy({
            meta,
            slots: slots.get(id)!.map(({ match, ...rest }) => {
              void match;
              return rest;
            }),
          })
        : null;
    },
    async slot(id, k) {
      const slot = slots.get(id)?.find((s) => s.key === k);
      return slot ? copy(slot) : null;
    },
    async list(user, offset) {
      return [...metas.values()]
        .filter((m) => m.owner_id === user || slots.get(m.id)?.some((s) => s.scorer_id === user))
        .slice(offset, offset + 50)
        .map(
          (m): LiveListItem => ({
            id: m.id,
            sourceId: m.source_id,
            name: m.tournament.name,
            format: m.tournament.format,
            squadCount: m.tournament.teams.length,
            public: m.published,
            role: m.owner_id === user ? 'owner' : 'scorer',
          })
        );
    },
    async findSource(user, source) {
      return [...metas.values()].find((m) => m.owner_id === user && m.source_id === source)?.id ?? null;
    },
    async discover(offset) {
      return [...metas.values()]
        .filter((m) => m.published && 'listed' in m.tournament && m.tournament.listed)
        .slice(offset, offset + 25)
        .map((m) => ({
          id: m.id,
          name: m.tournament.name,
          format: m.tournament.format,
          overs: m.tournament.overs,
          ground: m.tournament.ground,
          phase: m.tournament.phase ?? 'live',
          count: m.tournament.teams.length,
        }));
    },
    async create(meta, rows) {
      metas.set(meta.id, copy(meta));
      slots.set(meta.id, copy(rows));
      return true;
    },
    async change(c: Change) {
      const meta = metas.get(c.id);
      if (!meta || meta.revision !== c.revision) return false;
      if (c.slot) {
        const rows = slots.get(c.id)!;
        const n = rows.findIndex((s) => s.key === c.key && s.version === c.version);
        if (n < 0) return false;
        rows[n] = copy({ ...c.slot, version: rows[n].version + 1 });
      }
      if (c.bump) {
        meta.revision++;
        if (c.tournament) meta.tournament = copy(c.tournament);
        if (c.published !== undefined) meta.published = c.published;
      }
      return true;
    },
  };

  const matchRepo: MatchRepository = {
    async get() {
      return null;
    },
    async list() {
      return [];
    },
    async create() {
      return false;
    },
    async save() {
      return false;
    },
  };

  const app = buildApp({
    repo: matchRepo,
    liveRepo: repo,
    authenticate: async (token) => (['owner', 'viewer'].includes(token) ? token : null),
    pepper: 'p'.repeat(32),
  });
  return { app };
}

const auth = (u = 'viewer') => ({ Authorization: 'Bearer ' + u });

function makeTour(id: string, name: string, overs = 6): Tournament {
  return {
    id,
    name,
    format: 'league',
    teams: [
      { id: 't1', name: 'OMR Warriors', players: ['Arun', 'Ravi'] },
      { id: 't2', name: 'Adyar Strikers', players: ['Karthik', 'Vijay'] },
    ],
    overs,
    playersPerSide: 2,
    ground: 'Marina Oval',
    createdAt: '2026-12-25T10:00:00Z',
    edits: {},
  };
}

test('live matches feed requires auth and returns only active discoverable matches', async () => {
  const { app } = setup();

  assert.equal((await request(app).get('/api/v1/live-matches')).status, 401);

  // Publish listed live tournament and start scoring a fixture
  const pub = await request(app)
    .post('/api/v1/live-tournaments')
    .set(auth('owner'))
    .send({ tournament: makeTour('cup-1', 'Chennai Sixes', 6), matches: [], listed: true });
  assert.equal(pub.status, 201);
  const tid = pub.body.id as string;
  const fkey = pub.body.fixtures[0].key as string;

  // Before scoring starts, feed has no active match
  let feed = await request(app).get('/api/v1/live-matches').set(auth('viewer'));
  assert.equal(feed.status, 200);
  assert.equal(feed.body.matches.length, 0);

  // Start fixture + score 1 ball
  const start = await request(app)
    .post(`/api/v1/live-tournaments/${tid}/fixtures/${fkey}/start`)
    .set(auth('owner'))
    .send({ version: 0, battingFirst: 0 });
  assert.equal(start.status, 200);

  const s1 = await request(app)
    .post(`/api/v1/live-tournaments/${tid}/fixtures/${fkey}/events`)
    .set(auth('owner'))
    .send({
      version: start.body.version,
      eventId: 'e-start',
      command: { type: 'start', striker: 'Arun', nonStriker: 'Ravi', bowler: 'Karthik' },
    });
  assert.equal(s1.status, 200);

  const b1 = await request(app)
    .post(`/api/v1/live-tournaments/${tid}/fixtures/${fkey}/events`)
    .set(auth('owner'))
    .send({
      version: s1.body.version,
      eventId: 'e-ball-1',
      command: { type: 'delivery', runs: 4 },
    });
  assert.equal(b1.status, 200);

  // Publish unlisted tournament too — should NOT appear in general feed
  const hiddenPub = await request(app)
    .post('/api/v1/live-tournaments')
    .set(auth('owner'))
    .send({ tournament: makeTour('cup-2', 'Private Office Cup', 6), matches: [], listed: false });
  assert.equal(hiddenPub.status, 201);

  feed = await request(app).get('/api/v1/live-matches').set(auth('viewer'));
  assert.equal(feed.status, 200);
  assert.equal(feed.body.matches.length, 1);
  assert.equal(feed.body.matches[0].tournamentName, 'Chennai Sixes');
  assert.equal(feed.body.matches[0].teams[0].score, '4/0');

  // Search and format filtering
  const searchMiss = await request(app).get('/api/v1/live-matches?q=Velachery').set(auth('viewer'));
  assert.equal(searchMiss.body.matches.length, 0);
  const searchHit = await request(app).get('/api/v1/live-matches?q=OMR&format=short').set(auth('viewer'));
  assert.equal(searchHit.body.matches.length, 1);
  const formatMiss = await request(app).get('/api/v1/live-matches?format=long').set(auth('viewer'));
  assert.equal(formatMiss.body.matches.length, 0);

  // Native single match snapshot is read-only and exposes no private metadata
  assert.equal(
    (await request(app).get(`/api/v1/live-matches/tournament/${tid}/${fkey}`)).status,
    401
  );
  const snap = await request(app)
    .get(`/api/v1/live-matches/tournament/${tid}/${fkey}`)
    .set(auth('viewer'));
  assert.equal(snap.status, 200);
  assert.equal(snap.body.scorecard.innings[0].runs, 4);
  assert.equal(snap.body.scorecard.innings[0].history.length, 1);
  assert.deepEqual(snap.body.teams[0].players, ['Arun', 'Ravi']);
  const serialized = JSON.stringify(snap.body);
  assert.ok(!serialized.includes('owner_id'));
  assert.ok(!serialized.includes('scorer_id'));
  assert.ok(!serialized.includes('invite_hash'));
  assert.ok(!serialized.includes('"events"'));
  assert.ok(!serialized.includes('e-ball-1'));

  // Published tournaments cannot be made private (server-enforced public-only rule)
  const current = await request(app).get(`/api/v1/live-tournaments/${tid}`).set(auth('owner'));
  assert.equal(current.status, 200);
  const hide = await request(app)
    .post(`/api/v1/live-tournaments/${tid}/visibility`)
    .set(auth('owner'))
    .send({ revision: current.body.revision, published: false });
  assert.equal(hide.status, 400);
  assert.equal(
    (await request(app).get(`/api/v1/live-matches/tournament/${tid}/${fkey}`).set(auth('viewer'))).status,
    200
  );
});
