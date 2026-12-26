import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './app.ts';
import type { MatchRepository } from './collaboration.ts';
import type { Change, LiveMeta, LiveRepository, SlotRow } from './live-tournament.ts';
import type { ClubRow, CricketRepository, RosterMember } from './modules/players/service.ts';
import type { CricketProfile } from '../../shared/cricket/types.ts';
import type { LiveListItem } from '../../shared/live-tournament/types.ts';

function setup() {
  const metas = new Map<string, LiveMeta>();
  const slots = new Map<string, SlotRow[]>();
  const teams = new Map<string, ClubRow>();
  const rosters = new Map<string, string[]>();
  const profiles = new Map<string, CricketProfile>();
  const copy = <T>(x: T): T => structuredClone(x);

  const mkTeam = (id: string, owner: string, name: string, count = 11) => {
    const members: string[] = [];
    for (let i = 0; i < count; i++) {
      const uid = `${id}-p${i}`;
      members.push(uid);
      profiles.set(uid, { displayName: `${name} P${i + 1}`, role: 'All-rounder', battingHand: 'Right-handed', bowlingStyle: '', location: '' });
    }
    teams.set(id, { id, name, owner_id: owner, captain_id: members[0], keeper_id: members[1] });
    rosters.set(id, members);
    return { clubId: `club:${id}`, members };
  };

  const t1 = mkTeam('11111111-1111-4111-8111-111111111111', 'owner1', 'OMR');
  const t2 = mkTeam('22222222-2222-4222-8222-222222222222', 'owner2', 'Adyar');

  const cricketRepo: CricketRepository = {
    async profile(u) { return profiles.get(u) ?? { displayName: u, role: 'Batter', battingHand: 'Right-handed', bowlingStyle: '', location: '' }; },
    async saveProfile() {},
    async getTeam(id) { return teams.get(id) ?? null; },
    async getTeamByHash() { return null; },
    async teamsFor(u) { return [...teams.values()].filter((t) => rosters.get(t.id)?.includes(u) || t.owner_id === u); },
    async roster(id): Promise<RosterMember[]> {
      return (rosters.get(id) ?? []).map((userId) => ({ userId, displayName: profiles.get(userId)?.displayName ?? userId, role: 'All-rounder' }));
    },
    async createTeam() {},
    async joinTeam() { return null; },
    async rotateCode() { return false; },
    async deleteTeam() { return false; },
    async setRole() { return false; },
    async renameTeam() { return false; },
    async removeMember() { return false; },
    async completedMatchesFor() { return []; },
  };

  const liveRepo: LiveRepository = {
    async meta(id) { return metas.has(id) ? copy(metas.get(id)!) : null; },
    async bundle(id) { const m = metas.get(id); return m ? copy({ meta: m, slots: slots.get(id)!.map(({ match, ...r }) => { void match; return r; }) }) : null; },
    async slot(id, k) { const s = slots.get(id)?.find((x) => x.key === k); return s ? copy(s) : null; },
    async list(user, offset) {
      return [...metas.values()].filter((m) => m.owner_id === user).slice(offset, offset + 50).map((m): LiveListItem => ({ id: m.id, sourceId: m.source_id, name: m.tournament.name, format: m.tournament.format, squadCount: m.tournament.teams.length, public: m.published, role: 'owner' }));
    },
    async findSource() { return null; },
    async create(meta, rows) { metas.set(meta.id, copy(meta)); slots.set(meta.id, copy(rows)); return true; },
    async change(c: Change) {
      const m = metas.get(c.id);
      if (!m || m.revision !== c.revision) return false;
      if (c.bump) { m.revision++; if (c.tournament) m.tournament = copy(c.tournament); if (c.published !== undefined) m.published = c.published; }
      return true;
    },
  };

  // Monkeypatch roster check in Cricket.team to allow owner1/owner2 who own the club
  rosters.get('11111111-1111-4111-8111-111111111111')!.push('owner1');
  rosters.get('22222222-2222-4222-8222-222222222222')!.push('owner2');

  const matchRepo: MatchRepository = { async get() { return null; }, async list() { return []; }, async create() { return false; }, async save() { return false; } };
  const app = buildApp({
    repo: matchRepo,
    liveRepo,
    cricketRepo,
    authenticate: async (token) => (['org', 'owner1', 'owner2'].includes(token) ? token : null),
    pepper: 'p'.repeat(32),
  });
  return { app, t1, t2 };
}

const auth = (u: string) => ({ Authorization: 'Bearer ' + u });

test('registration supports changes-requested resubmission, waitlist, withdraw, snapshot versioning and CAS', async () => {
  const { app, t1, t2 } = setup();

  const opened = await request(app)
    .post('/api/v1/live-tournaments/open')
    .set(auth('org'))
    .send({ name: 'Open Cup', format: 'league', overs: 6, ground: 'Oval' });
  assert.equal(opened.status, 201);
  const id = opened.body.id as string;

  // Unauthorized team owner cannot submit another team
  assert.equal(
    (await request(app).post(`/api/v1/live-tournaments/${id}/apply`).set(auth('owner2')).send({ team: t1.clubId, players: t1.members })).status,
    404
  );

  // Valid submission -> v1 pending
  const a1 = await request(app)
    .post(`/api/v1/live-tournaments/${id}/apply`)
    .set(auth('owner1'))
    .send({ team: t1.clubId, players: t1.members });
  assert.equal(a1.status, 200);
  assert.equal(a1.body.snapshotVersion, 1);

  const pending = await request(app).get('/api/v1/public/tournaments/'+id).expect(200);
  assert.deepEqual(pending.body.teamNames, []);
  assert.equal(pending.body.squadCount, 0);
  // Organizer requests changes
  let d = await request(app).get(`/api/v1/live-tournaments/${id}`).set(auth('org'));
  const cr = await request(app)
    .post(`/api/v1/live-tournaments/${id}/manage`)
    .set(auth('org'))
    .send({ kind: 'request-changes', revision: d.body.revision, team: t1.clubId, reason: 'Verify reserve order' });
  assert.equal(cr.status, 200);

  // Team resubmits -> v2 pending
  const a2 = await request(app)
    .post(`/api/v1/live-tournaments/${id}/apply`)
    .set(auth('owner1'))
    .send({ team: t1.clubId, players: t1.members });
  assert.equal(a2.status, 200);
  assert.equal(a2.body.snapshotVersion, 2);

  // Waitlist then approve
  d = await request(app).get(`/api/v1/live-tournaments/${id}`).set(auth('org'));
  const wl = await request(app)
    .post(`/api/v1/live-tournaments/${id}/manage`)
    .set(auth('org'))
    .send({ kind: 'waitlist', revision: d.body.revision, team: t1.clubId });
  assert.equal(wl.status, 200);

  // Stale revision rejected (409)
  assert.equal(
    (await request(app).post(`/api/v1/live-tournaments/${id}/manage`).set(auth('org')).send({ kind: 'approve', revision: d.body.revision, team: t1.clubId })).status,
    409
  );

  // Fresh revision approves waitlisted team
  const ap = await request(app)
    .post(`/api/v1/live-tournaments/${id}/manage`)
    .set(auth('org'))
    .send({ kind: 'approve', revision: wl.body.revision, team: t1.clubId });
  assert.equal(ap.status, 200);

  // Approved team cannot withdraw self
  assert.equal(
    (await request(app).post(`/api/v1/live-tournaments/${id}/applications/withdraw`).set(auth('owner1')).send({ team: t1.clubId })).status,
    409
  );

  // Team 2 applies and withdraws cleanly
  const b1 = await request(app)
    .post(`/api/v1/live-tournaments/${id}/apply`)
    .set(auth('owner2'))
    .send({ team: t2.clubId, players: t2.members });
  assert.equal(b1.status, 200);
  const listed = await request(app).get('/api/v1/public/tournaments/'+id).expect(200);
  assert.deepEqual(listed.body.teamNames, ['OMR']);
  assert.equal(listed.body.squadCount, 1);
  assert.equal(listed.body.fixtures.length, 0);
  // Withdraw team 2 cleanly
  const wd = await request(app)
    .post(`/api/v1/live-tournaments/${id}/applications/withdraw`)
    .set(auth('owner2'))
    .send({ team: t2.clubId });
  assert.equal(wd.status, 200);
  assert.equal(wd.body.status, 'withdrawn');

  // Privacy regression: public tournament response must NEVER expose applicationHistory, applicant IDs or reasons
  const pub = await request(app).get(`/api/v1/public/tournaments/${id}`);
  assert.equal(pub.status, 200);
  const serialized = JSON.stringify(pub.body);
  assert.ok(!serialized.includes('applicationHistory'));
  assert.ok(!serialized.includes('applications'));
  assert.ok(!serialized.includes('Verify reserve order'));
  assert.ok(!serialized.includes('Withdrawn by team owner'));
});

test('registration respects opening day, squad cap and format limits',async()=>{
 const {app,t1}=setup();
 const base='/api/v1/live-tournaments';
 const open=(rules:object)=>request(app).post(base+'/open').set(auth('org')).send({name:'Cup',format:'league',overs:6,ground:'Oval',...rules});
 await open({maxTeams:17}).expect(400);
 await open({timeZone:'Invalid/Zone'}).expect(400);
 await open({regStartDate:'2099-02-31'}).expect(400);
 for(const rules of [{regStartDate:'2099-01-01',timeZone:'Asia/Kolkata'},{squadSize:11}]){
  const r=await open({...rules,eligibility:'Local clubs',instructions:'Bring ID'}).expect(201);
  const {body}=await request(app).get('/api/v1/public/tournaments/'+r.body.id).expect(200);
  assert.equal(body.registration.state,rules.squadSize?'open':'upcoming');
  assert.equal(body.registration.squadSize,rules.squadSize??15);
  assert.equal(body.registration.eligibility,'Local clubs');
  assert.equal(body.registration.instructions,'Bring ID');
  const apply=(players:string[])=>request(app).post(base+'/'+r.body.id+'/apply').set(auth('owner1')).send({team:t1.clubId,players});
  await apply(t1.members).expect(409);
  await apply(t1.members.slice(0,11)).expect(rules.squadSize?200:409);
 }
});
