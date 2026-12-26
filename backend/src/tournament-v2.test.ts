import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createTournamentV2Router } from './modules/tournaments/v2-routes.ts';
import type {
  ActivityRow,
  AnnouncementRow,
  AwardRow,
  MemberRow,
  TournamentV2Repository,
  VenueRow,
} from './modules/tournaments/v2-repository.ts';
import { errorHandler } from './middleware.ts';
import { createSupabaseTournamentV2Repo } from './modules/tournaments/v2-repository.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TournamentRole } from '../../shared/tournament/lifecycle.ts';

const OWNER = '00000000-0000-4000-8000-000000000001';
const SCORER = '00000000-0000-4000-8000-000000000002';
const VIEWER = '00000000-0000-4000-8000-000000000003';
const TOUR_ID = '11111111-1111-4111-8111-111111111111';

function memoryRepo(): TournamentV2Repository {
  const venues: VenueRow[] = [];
  const members: MemberRow[] = [];
  const follows = new Map<string, Set<string>>();
  const awards: AwardRow[] = [];
  const announcements: AnnouncementRow[] = [];
  const activity: ActivityRow[] = [];
  let seq = 1;
  const nextId = () => `22222222-2222-4222-8222-${String(seq++).padStart(12, '0')}`;

  return {
    async getRole(tournamentId, userId) {
      if (tournamentId !== TOUR_ID) return null;
      if (userId === OWNER) return 'OWNER';
      return (members.find((m) => m.tournament_id === tournamentId && m.user_id === userId)?.role ?? 'VIEWER') as TournamentRole;
    },
    async listVenues(tId) { return venues.filter((v) => v.tournament_id === tId); },
    async createVenue(row) { const v: VenueRow = { ...row, id: nextId(), created_at: new Date().toISOString() }; venues.push(v); return v; },
    async deleteVenue(tId, vId) { const i = venues.findIndex((v) => v.tournament_id === tId && v.id === vId); if (i < 0) return false; venues.splice(i, 1); return true; },
    async listMembers(tId) { return members.filter((m) => m.tournament_id === tId); },
    async upsertMember(row) {
      const existing = members.find((m) => m.tournament_id === row.tournament_id && m.user_id === row.user_id);
      if (existing) { existing.role = row.role; existing.updated_at = new Date().toISOString(); return existing; }
      const m: MemberRow = { ...row, id: nextId(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      members.push(m);
      return m;
    },
    async removeMember(tId, uId) { const i = members.findIndex((m) => m.tournament_id === tId && m.user_id === uId); if (i < 0) return false; members.splice(i, 1); return true; },
    async follow(tId, uId) { const set = follows.get(uId) ?? new Set(); set.add(tId); follows.set(uId, set); },
    async unfollow(tId, uId) { follows.get(uId)?.delete(tId); },
    async listFollowedIds(uId) { return [...(follows.get(uId) ?? [])]; },
    async listAwards(tId) { return awards.filter((a) => a.tournament_id === tId); },
    async upsertAward(row) {
      const i = awards.findIndex((a) => a.tournament_id === row.tournament_id && a.award_id === row.award_id);
      const next: AwardRow = { ...row, id: i >= 0 ? awards[i].id : nextId(), confirmed_at: new Date().toISOString() };
      if (i >= 0) awards[i] = next; else awards.push(next);
      return next;
    },
    async listAnnouncements(tId, vis) { return announcements.filter((a) => a.tournament_id === tId && vis.includes(a.visibility)); },
    async createAnnouncement(row) { const a: AnnouncementRow = { ...row, id: nextId(), created_at: new Date().toISOString() }; announcements.push(a); return a; },
    async deleteAnnouncement(tId, aId) { const i = announcements.findIndex((a) => a.tournament_id === tId && a.id === aId); if (i < 0) return false; announcements.splice(i, 1); return true; },
    async logActivity(row) { const l: ActivityRow = { ...row, id: nextId(), created_at: new Date().toISOString() }; activity.push(l); return l; },
    async listActivity(tId) { return activity.filter((a) => a.tournament_id === tId); },
  };
}

test('Tournament V2 CRUD routes enforce RBAC, audit logs, and unified format limits', async () => {
  const repo = memoryRepo();
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.locals.userId = req.header('x-user') ?? VIEWER;
    next();
  });
  app.use('/api/v1/tournaments', createTournamentV2Router(repo,{async awardLeaders(){return [{key:'p1',name:'Arjun',team:{id:'1',name:'Kings',players:[]},runs:140,matches:2,balls:85,highScore:80,fours:4,sixes:5,wickets:0,bowledBalls:0,conceded:0,batted:true,bowled:false}]}}));
  app.use(errorHandler);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', () => r()));
  const { port } = server.address() as { port: number };
  const call = (path: string, method = 'GET', user = OWNER, body?: unknown) =>
    fetch(`http://127.0.0.1:${port}/api/v1/tournaments${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-user': user },
      body: body ? JSON.stringify(body) : undefined,
    });

  try {
    const admin = '00000000-0000-4000-8000-000000000004';
    await repo.upsertMember({tournament_id:TOUR_ID,user_id:admin,role:'ADMIN',invited_by:OWNER});
    for (const user of [VIEWER, admin]) {
      for (const route of ['venues','members','activity']) {
        assert.equal((await call('/'+TOUR_ID+'/'+route, 'GET', user)).status,403);
      }
      for (const route of ['venues','members','awards','announcements']) {
        assert.equal((await call('/'+TOUR_ID+'/'+route, 'POST', user, {})).status,403);
      }
      const awards=await (await call('/'+TOUR_ID+'/awards', 'GET', user)).json();
      assert.deepEqual(awards.suggestions,[]);
    }

    // 1. Preview 32-team group-knockout
    const prev = await call('/fixtures/preview', 'POST', VIEWER, {
      format: 'group-knockout',
      teamCount: 32,
      groupCount: 8,
    });
    assert.equal(prev.status, 200);
    const prevJson = (await prev.json()) as { totalFixtures: number };
    assert.equal(prevJson.totalFixtures, 63);

    // 2. Viewer cannot create a venue
    const denyVenue = await call(`/${TOUR_ID}/venues`, 'POST', VIEWER, { name: 'Park Ground' });
    assert.equal(denyVenue.status, 403);

    // 3. Owner creates venue & invites scorer
    const okVenue = await call(`/${TOUR_ID}/venues`, 'POST', OWNER, { name: 'Main Stadium', open_minutes: 480, close_minutes: 1200 });
    assert.equal(okVenue.status, 201);
    const addScorer = await call(`/${TOUR_ID}/members`, 'POST', OWNER, { userId: SCORER, role: 'SCORER' });
    assert.equal(addScorer.status, 201);

    // 4. Scorer still cannot post announcements or manage awards
    const denyAnn = await call(`/${TOUR_ID}/announcements`, 'POST', SCORER, { title: 'Hi', body: 'Blocked' });
    assert.equal(denyAnn.status, 403);

    // 5. Owner posts announcement, confirms award, viewer cannot override
    const okAnn = await call(`/${TOUR_ID}/announcements`, 'POST', OWNER, { title: 'Start Time', body: '9 AM sharp' });
    assert.equal(okAnn.status, 201);
    const badOverride = await call(`/${TOUR_ID}/awards`, 'POST', OWNER, {
      awardId: 'orange-cap',
      title: 'Orange Cap',
      playerKey: 'p1',
      playerName: 'Arjun',
      teamName: 'Kings',
      valueLabel: '140 runs',
      isOverride: true,
      reason: '',
    });
    assert.equal(badOverride.status, 400);
    const okAward = await call(`/${TOUR_ID}/awards`, 'POST', OWNER, {
      awardId: 'orange-cap',
      title: 'Orange Cap',
      playerKey: 'p1',
      playerName: 'Arjun',
      teamName: 'Kings',
      valueLabel: '140 runs',
    });
    assert.equal(okAward.status, 201);

    const fake=await call('/'+TOUR_ID+'/awards','POST',OWNER,{awardId:'orange-cap',title:'Orange Cap',playerKey:'p1',playerName:'Arjun',teamName:'Kings',valueLabel:'999 runs'});
    assert.equal(fake.status,409);
    for(const route of ['follow','awards','announcements'])assert.equal((await call('/'+SCORER+'/'+route,route==='follow'?'POST':'GET',VIEWER)).status,404);
    await call('/'+TOUR_ID+'/announcements','POST',OWNER,{title:'Squad only',body:'Private',visibility:'participants'});
    const feed=await (await call('/'+TOUR_ID+'/announcements','GET',VIEWER)).json() as {announcements:unknown[]};
    assert.equal(feed.announcements.length,1);
    assert.equal((await call('/'+TOUR_ID+'/members','POST',OWNER,{userId:OWNER,role:'PLAYER'})).status,403);
    // 6. Follow / unfollow
    assert.equal((await call(`/${TOUR_ID}/follow`, 'POST', VIEWER)).status, 200);
    const followed = (await (await call('/following', 'GET', VIEWER)).json()) as { tournamentIds: string[] };
    assert.deepEqual(followed.tournamentIds, [TOUR_ID]);
    assert.equal((await call(`/${TOUR_ID}/follow`, 'DELETE', VIEWER)).status, 200);

    // 7. Activity log captured mutations
    await call('/'+TOUR_ID+'/announcements','POST',OWNER,{title:'Creator only',body:'Private note',visibility:'organizers'});
    for (const user of [VIEWER,SCORER,admin,OWNER]) {
      const feed=await (await call('/'+TOUR_ID+'/announcements','GET',user)).json();
      assert.equal(JSON.stringify(feed).includes('Private note'),user===OWNER);
    }
    const logs = (await (await call(`/${TOUR_ID}/activity`, 'GET', OWNER)).json()) as { activity: ActivityRow[] };
    assert.ok(logs.activity.length >= 4);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test('a membership labelled OWNER cannot override the tournament creator', async () => {
  const client = {
    from(table: string) {
      return {
        select() { return this; },
        eq() { return this; },
        async maybeSingle() {
          return {data: table === 'live_tournaments' ? {owner_id: OWNER, published: true} : {role: 'OWNER'}};
        },
      };
    },
  };
  const repo = createSupabaseTournamentV2Repo(client as unknown as SupabaseClient);
  assert.equal(await repo.getRole(TOUR_ID, OWNER), 'OWNER');
  assert.equal(await repo.getRole(TOUR_ID, VIEWER), 'VIEWER');
});
