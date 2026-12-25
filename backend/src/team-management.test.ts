import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { buildApp } from './app.ts';
import type { MatchRepository, Row } from './collaboration.ts';
import { careerStats, rosterLabels, type ClubRow, type CricketRepository, type RosterMember } from './modules/players/service.ts';
import type { CricketProfile } from '../../shared/cricket/types.ts';
import { derive } from '../../shared/scoring-engine/index.ts';

function setup() {
  const profiles = new Map<string, CricketProfile>();
  const teams = new Map<string, ClubRow & { hash: string }>();
  const rosters = new Map<string, string[]>();
  const completed: Row[] = [];

  const profile = (name: string, role: CricketProfile['role'] = 'Batter'): CricketProfile => ({
    displayName: name,
    role,
    battingHand: 'Right-handed',
    bowlingStyle: '',
    location: 'Chennai',
  });
  profiles.set('owner', profile('Arun', 'Batter'));
  profiles.set('member1', profile('Arun', 'Bowler')); // Same display name, different UUID!
  profiles.set('outsider', profile('Vijay', 'All-rounder'));

  const cricketRepo: CricketRepository = {
    async profile(u) {
      return profiles.get(u) ?? null;
    },
    async saveProfile(u, p) {
      profiles.set(u, p);
    },
    async getTeam(id) {
      return teams.get(id) ?? null;
    },
    async getTeamByHash(hash) {
      return [...teams.values()].find((t) => t.hash === hash) ?? null;
    },
    async teamsFor(u) {
      return [...teams.values()].filter((t) => rosters.get(t.id)?.includes(u));
    },
    async roster(id): Promise<RosterMember[]> {
      return (rosters.get(id) ?? []).map((userId) => ({
        userId,
        displayName: profiles.get(userId)?.displayName ?? userId,
        role: profiles.get(userId)?.role,
      }));
    },
    async createTeam(id, owner, name, hash) {
      teams.set(id, { id, owner_id: owner, name, hash, captain_id: null, vice_captain_id: null, keeper_id: null });
      rosters.set(id, [owner]);
    },
    async joinTeam(u, hash) {
      const t = [...teams.values()].find((x) => x.hash === hash);
      if (!t) return null;
      const list = rosters.get(t.id)!;
      if (!list.includes(u)) list.push(u);
      return t.id;
    },
    async rotateCode(id, owner, hash) {
      const t = teams.get(id);
      if (!t || t.owner_id !== owner) return false;
      t.hash = hash;
      return true;
    },
    async deleteTeam(id, owner) {
      const t = teams.get(id);
      if (!t || t.owner_id !== owner) return false;
      teams.delete(id);
      rosters.delete(id);
      return true;
    },
    async setRole(id, owner, role, member) {
      const t = teams.get(id);
      if (!t || (t.owner_id !== owner && !(t.manager_ids ?? []).includes(owner))) return false;
      if (role === 'captain') t.captain_id = member;
      else if (role === 'vice-captain') t.vice_captain_id = member;
      else t.keeper_id = member;
      return true;
    },
    async transferOwner(id, owner, newOwner) {
      const t = teams.get(id);
      if (!t || t.owner_id !== owner) return false;
      t.owner_id = newOwner;
      return true;
    },
    async teamMatches(id) {
      return completed.filter((r) => r.config.teams.some((t) => t.id === id));
    },
    async renameTeam(id, owner, name) {
      const t = teams.get(id);
      if (!t || t.owner_id !== owner) return false;
      t.name = name;
      return true;
    },
    async removeMember(id, u) {
      const list = rosters.get(id);
      if (!list) return false;
      const idx = list.indexOf(u);
      if (idx < 0) return false;
      list.splice(idx, 1);
      return true;
    },
    async completedMatchesFor() {
      return completed;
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
    cricketRepo,
    authenticate: async (token) => (['owner', 'member1', 'outsider'].includes(token) ? token : null),
    pepper: 'p'.repeat(32),
  });
  return { app, completed };
}

const auth = (u: string) => ({ Authorization: 'Bearer ' + u });

test('duplicate display names stay distinct by userId and never merge', () => {
  const labeled = rosterLabels([
    { userId: 'u2', displayName: 'Arun', role: 'Bowler' },
    { userId: 'u1', displayName: 'Arun', role: 'Batter' },
  ]);
  assert.equal(labeled.length, 2);
  assert.notEqual(labeled[0].scoreName, labeled[1].scoreName);
  assert.equal(labeled[0].userId, 'u1');
  assert.equal(labeled[1].userId, 'u2');
});

test('team permissions, vice-captain role, ownership transfer, and historical stats preservation', async () => {
  const { app, completed } = setup();

  const created = await request(app).post('/api/v1/cricket/teams').set(auth('owner')).send({ name: 'Marina XI' });
  assert.equal(created.status, 201);
  const id = created.body.team.id as string;
  const code = created.body.code as string;

  // Join with same display name "Arun" -> distinct scoreName
  const joined = await request(app).post('/api/v1/cricket/teams/join').set(auth('member1')).send({ code });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.players.length, 2);
  assert.notEqual(joined.body.players[0], joined.body.players[1]);

  // Non-owner cannot assign roles, rename, transfer owner, or delete
  assert.equal(
    (await request(app).post(`/api/v1/cricket/teams/${id}/role`).set(auth('member1')).send({ role: 'captain', memberId: 'member1' })).status,
    403
  );
  assert.equal(
    (await request(app).post(`/api/v1/cricket/teams/${id}/transfer-owner`).set(auth('member1')).send({ memberId: 'member1' })).status,
    403
  );
  assert.equal((await request(app).post(`/api/v1/cricket/teams/${id}/delete`).set(auth('member1'))).status, 403);

  // Outsider cannot read team details or stats
  assert.equal((await request(app).get(`/api/v1/cricket/teams/${id}`).set(auth('outsider'))).status, 404);
  assert.equal((await request(app).get(`/api/v1/cricket/teams/${id}/stats`).set(auth('outsider'))).status, 404);

  // Owner assigns vice-captain & verifies role snapshot
  const vc = await request(app)
    .post(`/api/v1/cricket/teams/${id}/role`)
    .set(auth('owner'))
    .send({ role: 'vice-captain', memberId: 'member1' });
  assert.equal(vc.status, 200);
  assert.ok(vc.body.viceCaptain);
  assert.equal(vc.body.members.find((m: { id: string }) => m.id === 'member1').role, 'Bowler');

  // Seed completed verified match where member1 scored runs
  const cfg = {
    id: 'hist-1',
    teams: [
      { id, name: 'Marina XI', players: ['Arun', 'Arun (2)'] },
      { id: 'opp', name: 'Rivals', players: ['R1', 'R2'] },
    ] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }],
    overs: 1,
    playersPerSide: 2,
    battingFirst: 0 as const,
    ground: 'Marina',
    createdAt: '2026-12-20T10:00:00Z',
  };
  const events = [
    { id: 'e1', at: '2026-12-20T10:01:00Z', type: 'start' as const, striker: 'Arun', nonStriker: 'Arun (2)', bowler: 'R1' },
    { id: 'e2', at: '2026-12-20T10:02:00Z', type: 'delivery' as const, runs: 6 },
    { id: 'e3', at: '2026-12-20T10:03:00Z', type: 'delivery' as const, runs: 0, dismissal: 'bowled' as const },
    { id: 'e4', at: '2026-12-20T10:04:00Z', type: 'start' as const, striker: 'R1', nonStriker: 'R2', bowler: 'Arun' },
    { id: 'e5', at: '2026-12-20T10:05:00Z', type: 'delivery' as const, runs: 0, dismissal: 'bowled' as const },
  ];
  completed.push({
    id: 'hist-1',
    owner_id: 'owner',
    active_scorer_id: 'owner',
    representative_a_id: 'owner',
    representative_b_id: 'outsider',
    config: cfg,
    events,
    scorecard: derive({ config: cfg, events }),
    version: 5,
    scoring_epoch: 0,
    first_innings_confirmed: true,
    previous_scorer_id: null,
    representative_invite: null,
    viewer_invite: null,
    confirmations: ['owner', 'outsider'],
    verified_at: '2026-12-20T10:06:00Z',
    updated_at: '2026-12-20T10:06:00Z',
    player_links: [
      { side: 0, userId: 'member1', scoreName: 'Arun' },
      { side: 0, userId: 'owner', scoreName: 'Arun (2)' },
    ],
  });

  // Check team stats
  const st = await request(app).get(`/api/v1/cricket/teams/${id}/stats`).set(auth('owner'));
  assert.equal(st.status, 200);
  assert.equal(st.body.matches, 1);
  assert.equal(st.body.wins, 1);
  assert.equal(st.body.runsFor, 6);

  // Transfer ownership to member1, then remove old owner -> historical stats remain intact!
  const tx = await request(app)
    .post(`/api/v1/cricket/teams/${id}/transfer-owner`)
    .set(auth('owner'))
    .send({ memberId: 'member1' });
  assert.equal(tx.status, 200);
  assert.equal(tx.body.isOwner, false);

  const removed = await request(app)
    .post(`/api/v1/cricket/teams/${id}/remove-member`)
    .set(auth('member1'))
    .send({ memberId: 'owner' });
  assert.equal(removed.status, 200);

  // Historical player career stats preserved after membership removal
  const statsAfter = careerStats(completed, 'member1');
  assert.equal(statsAfter.matches, 1);
  assert.equal(statsAfter.runs, 6);
  assert.equal(statsAfter.wickets, 1);
});
