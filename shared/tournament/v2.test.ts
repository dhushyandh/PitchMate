import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertPermission,
  deriveTournamentStatus,
  getNextActionHint,
  hasPermission,
  validateTransition,
} from './lifecycle.ts';
import { FORMAT_SPECS, MATCH_PRESETS, getFormatSpec } from './formats.ts';
import {
  autoScheduleFixtures,
  detectScheduleConflicts,
  hhmmToMinutes,
  intervalsOverlap,
  minutesToHHMM,
} from './scheduler.ts';
import { suggestTournamentAwards } from './awards.ts';
import {
  generateFixtures,
  groupStandings,
  tournamentView,
  validateTournament,
  type Leader,
  type Tournament,
} from './index.ts';
import { getFormatLimit, largeLeagueWarning } from './limits.ts';

test('lifecycle enforces valid transitions and blocks invalid ones', () => {
  assert.equal(validateTransition('DRAFT', 'FIXTURES_READY', { teamCount: 4, minTeams: 2 }).ok, true);
  assert.equal(validateTransition('DRAFT', 'FIXTURES_READY', { teamCount: 1, minTeams: 2 }).ok, false);
  assert.equal(
    validateTransition('REGISTRATION_CLOSED', 'FIXTURES_READY', { teamCount: 6, minTeams: 4, pendingApplications: 2 }).ok,
    false
  );
  assert.equal(
    validateTransition('LIVE', 'COMPLETED', { teamCount: 4, minTeams: 2, unresolvedFixtures: 1 }).ok,
    false
  );
  assert.equal(
    validateTransition('LIVE', 'COMPLETED', { teamCount: 4, minTeams: 2, unresolvedFixtures: 0 }).ok,
    true
  );
  assert.equal(validateTransition('ARCHIVED', 'LIVE', { teamCount: 4, minTeams: 2 }).ok, false);
});

test('RBAC permission matrix restricts sensitive organizer actions', () => {
  assert.equal(hasPermission('OWNER', 'cancel_tournament'), true);
  assert.equal(hasPermission('ADMIN', 'cancel_tournament'), false);
  for (const role of ['ADMIN','SCORER','TEAM_MANAGER','UMPIRE','PLAYER','VIEWER'] as const) {
    for (const permission of ['edit_tournament','approve_teams','edit_fixtures','assign_scorers',
      'disqualify_team','pause_tournament','cancel_tournament','transfer_ownership','manage_awards'] as const) {
      assert.equal(hasPermission(role, permission), false, role + ' / ' + permission);
      assert.equal(hasPermission('OWNER', permission), true);
    }
    assert.equal(hasPermission(role, 'view_public'), true);
  }
  assert.equal(hasPermission('SCORER', 'score_match'), true);
  assert.equal(hasPermission('SCORER', 'edit_fixtures'), false);
  assert.equal(hasPermission('VIEWER', 'score_match'), false);
  assert.equal(hasPermission('TEAM_MANAGER', 'submit_squad'), true);
  assert.throws(() => assertPermission('VIEWER', 'edit_tournament'));
});

test('deriveTournamentStatus and next action hints handle legacy tournaments', () => {
  const base: Tournament = {
    id: 't1',
    name: 'Local Cup',
    format: 'league',
    teams: [
      { id: 'a', name: 'A', players: ['p1', 'p2'] },
      { id: 'b', name: 'B', players: ['p3', 'p4'] },
    ],
    overs: 6,
    playersPerSide: 2,
    ground: 'Park',
    createdAt: '2026-12-24T00:00:00Z',
    edits: {},
  };
  assert.equal(deriveTournamentStatus(base, { finished: false, completed: 0, total: 1 }), 'FIXTURES_READY');
  assert.equal(deriveTournamentStatus(base, { finished: false, completed: 1, total: 2 }), 'LIVE');
  assert.equal(deriveTournamentStatus(base, { finished: true, completed: 1, total: 1 }), 'COMPLETED');
  assert.equal(deriveTournamentStatus({ ...base, archived: true }), 'ARCHIVED');
  assert.equal(deriveTournamentStatus({ ...base, phase: 'cancelled' }), 'CANCELLED');

  const hint = getNextActionHint('REGISTRATION_OPEN', { teamCount: 6, completed: 0, total: 0, pendingApplications: 2 });
  assert.match(hint.title, /2 pending applications/);
});

test('formats and match presets compute accurate match counts up to 64 teams', () => {
  assert.equal(getFormatSpec('league').estimateMatches(8), 28);
  assert.equal(getFormatSpec('league-final').estimateMatches(8), 29);
  assert.equal(getFormatSpec('league-semis').estimateMatches(8), 31);
  assert.equal(getFormatSpec('league-playoffs').estimateMatches(8), 32);
  assert.equal(getFormatSpec('knockout').estimateMatches(64), 63);
  assert.equal(getFormatSpec('knockout').estimateRounds(64), 6);
  assert.equal(getFormatSpec('double-round-robin').estimateMatches(4), 12);
  assert.ok(FORMAT_SPECS.length >= 6);
  assert.ok(MATCH_PRESETS.some((p) => p.id === 'T20' && p.overs === 20));
});

test('interval scheduler assigns non-overlapping multi-ground slots and detects conflicts', () => {
  assert.equal(intervalsOverlap(480, 600, 540, 660), true);
  assert.equal(intervalsOverlap(480, 600, 600, 720), false);
  assert.equal(minutesToHHMM(hhmmToMinutes('14:30')!), '14:30');

  const fixtures = [
    { key: 'L1-1', round: 1, status: 'ready' as const, teams: [{ id: 'a', name: 'A', players: [] }, { id: 'b', name: 'B', players: [] }] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }] },
    { key: 'L1-2', round: 1, status: 'ready' as const, teams: [{ id: 'c', name: 'C', players: [] }, { id: 'd', name: 'D', players: [] }] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }] },
    { key: 'L2-1', round: 2, status: 'ready' as const, teams: [{ id: 'a', name: 'A', players: [] }, { id: 'c', name: 'C', players: [] }] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }] },
  ];
  const result = autoScheduleFixtures({
    fixtures,
    venues: [
      { id: 'v1', name: 'Ground 1', openMinutes: 9 * 60, closeMinutes: 18 * 60 },
      { id: 'v2', name: 'Ground 2', openMinutes: 9 * 60, closeMinutes: 18 * 60 },
    ],
    startDate: '2026-12-26',
    matchDurationMinutes: 120,
    bufferMinutes: 30,
    minTeamRestMinutes: 60,
    maxMatchesPerTeamPerDay: 1,
  });

  assert.equal(result.conflicts.length, 0);
  assert.equal(result.assignments.length, 3);
  assert.notEqual(result.assignments[0].venueId, result.assignments[1].venueId);
  // Team A already played on day 1, so L2-1 must move to day 2.
  assert.equal(result.assignments[2].date, '2026-12-27');

  const conflicts = detectScheduleConflicts(
    { fixtureKey: 'NEW', date: '2026-12-26', time: '10:00', ground: 'Ground 1', teamIds: ['a', 'e'] },
    [{ fixtureKey: 'L1-1', date: '2026-12-26', time: '09:00', ground: 'Ground 1', teamIds: ['a', 'b'] }],
    120
  );
  assert.equal(conflicts.some((c) => c.code === 'GROUND_OCCUPIED'), true);
  assert.equal(conflicts.some((c) => c.code === 'TEAM_REST'), true);
});

test('award suggestion engine respects minimums and excludes zero-data awards', () => {
  const mk = (id: string, name: string, runs: number, balls: number, fours: number, sixes: number, wickets: number, bowledBalls: number, conceded: number): Leader => ({
    key: id,
    team: { id: 't-' + id, name: 'Team ' + id, players: [name] },
    name,
    matches: 3,
    runs,
    balls,
    highScore: Math.round(runs / 2),
    fours,
    sixes,
    wickets,
    bowledBalls,
    conceded,
    batted: balls > 0,
    bowled: bowledBalls > 0,
  });

  const awards = suggestTournamentAwards([
    mk('1', 'Arjun', 140, 80, 12, 6, 1, 12, 18),
    mk('2', 'Vikram', 45, 30, 4, 2, 7, 36, 24),
    mk('3', 'Cameo', 24, 6, 2, 2, 0, 0, 0), // Below 12-ball SR threshold
  ]);

  assert.equal(awards.find((a) => a.id === 'orange-cap')?.winner?.name, 'Arjun');
  assert.equal(awards.find((a) => a.id === 'purple-cap')?.winner?.name, 'Vikram');
  assert.equal(awards.find((a) => a.id === 'best-strike-rate')?.winner?.name, 'Arjun');
  assert.equal(awards.find((a) => a.id === 'best-economy')?.winner?.name, 'Vikram');
  assert.equal(awards.find((a) => a.id === 'most-sixes')?.winner?.name, 'Arjun');
  assert.equal(awards.find((a) => a.id === 'player-of-tournament')?.winner?.name, 'Vikram');
});

test('double round robin executes home and away legs with unified format limits', () => {
  const teams = Array.from({ length: 4 }, (_, i) => ({
    id: `t${i + 1}`,
    name: `Club ${i + 1}`,
    players: ['P1', 'P2', 'P3', 'P4'],
  }));
  const t: Tournament = {
    id: 'drr1',
    name: 'Double League',
    format: 'double-round-robin',
    teams,
    overs: 6,
    playersPerSide: 4,
    ground: 'Main Ground',
    createdAt: '2026-12-24T00:00:00Z',
    edits: {},
  };
  validateTournament(t);
  const fixtures = generateFixtures(t);
  assert.equal(fixtures.length, 12);
  assert.equal(getFormatLimit('double-round-robin').maxTeams, 12);
  assert.ok(largeLeagueWarning('double-round-robin', 10));
});

test('Scenario C: 32-team group-knockout generates 8 groups (48 group + 15 KO = 63 matches)', () => {
  const teams = Array.from({ length: 32 }, (_, i) => ({
    id: `gteam-${i + 1}`,
    name: `Team ${i + 1}`,
    players: ['P1', 'P2'],
  }));
  const t: Tournament = {
    id: 'gk32',
    name: 'Mega 32 Cup',
    format: 'group-knockout',
    groupCount: 8,
    teams,
    overs: 10,
    playersPerSide: 2,
    ground: 'Stadium',
    createdAt: '2026-12-24T00:00:00Z',
    edits: {},
  };
  const started = performance.now();
  validateTournament(t);
  const fixtures = generateFixtures(t);
  const view = tournamentView(t, [], false);
  const groups = groupStandings(t, view);
  const elapsedMs = performance.now() - started;

  const groupFixtures = fixtures.filter((f) => f.stage === 'league');
  const koFixtures = fixtures.filter((f) => f.stage !== 'league');
  assert.equal(groups.length, 8);
  assert.equal(groupFixtures.length, 48);
  assert.equal(koFixtures.length, 15);
  assert.equal(fixtures.length, 63);
  assert.ok(elapsedMs < 2000, `Expected fast 32-team generation, took ${elapsedMs.toFixed(1)}ms`);
});

test('64-team direct knockout generates 63 matches cleanly within unified limits', () => {
  const teams = Array.from({ length: 64 }, (_, i) => ({
    id: `k64-${i + 1}`,
    name: `KO Team ${i + 1}`,
    players: ['P1', 'P2'],
  }));
  const t: Tournament = {
    id: 'ko64',
    name: 'National Knockout 64',
    format: 'knockout',
    teams,
    overs: 6,
    playersPerSide: 2,
    ground: 'Arena',
    createdAt: '2026-12-24T00:00:00Z',
    edits: {},
  };
  validateTournament(t);
  const fixtures = generateFixtures(t);
  assert.equal(fixtures.length, 63);
  assert.equal(fixtures.filter((f) => f.stage === 'final').length, 1);
});

test('unresolved winners must rest and respect daily limits, including a final on a free third ground',()=>{
 const t:Tournament={id:'cup',name:'Cup',format:'knockout',teams:Array.from({length:4},(_,n)=>({id:String(n),name:'Team '+n,players:[]})),overs:6,playersPerSide:11,ground:'',createdAt:'2026-12-21',edits:{}};
 const request={fixtures:tournamentView(t,[],false).fixtures,venues:['A','B','C'].map(id=>({id,name:id,openMinutes:540,closeMinutes:1200})),startDate:'2026-12-25',matchDurationMinutes:120,bufferMinutes:30,minTeamRestMinutes:60,maxMatchesPerTeamPerDay:1};
 const {assignments}=autoScheduleFixtures(request);
 assert.deepEqual(assignments.map(s=>[s.date,s.time]),[['2026-12-25','09:00'],['2026-12-25','09:00'],['2026-12-26','09:00']]);
 const final=autoScheduleFixtures({...request,maxMatchesPerTeamPerDay:2}).assignments[2];
 assert.equal(final.date,'2026-12-25');
 assert.ok(final.startMin>=720);
});

test('save preserves occupied slots, rejects changed edits and refuses stale, paused or modified previews',async()=>{
 const {planSchedule,applyPlan}=await import('./scheduler.ts');
 const t:Tournament={id:'cup',name:'Cup',format:'knockout',teams:Array.from({length:4},(_,n)=>({id:String(n),name:'Team '+n,players:[]})),overs:6,playersPerSide:11,ground:'Oval',createdAt:'2026-12-21',edits:{'K1-1':{date:'2026-12-25',time:'09:00'}}};
 const options={venues:[{id:'a',name:'Oval',openMinutes:540,closeMinutes:1200}],startDate:'2026-12-25',matchDurationMinutes:120,bufferMinutes:30,minTeamRestMinutes:60,maxMatchesPerTeamPerDay:1};
 const p=planSchedule(t,[],options);
 assert.equal(p.assignments.length,2);
 assert.equal(p.assignments[0].time,'11:30');
 const updated=applyPlan(t,[],options,p,'now');
 assert.deepEqual(updated.edits['K1-1'],t.edits['K1-1']);
 assert.throws(()=>applyPlan(updated,[],options,p,'now'));
 assert.throws(()=>applyPlan({...t,phase:'paused'},[],options,p,'now'));
 assert.throws(()=>applyPlan(t,[],{...options,bufferMinutes:20},p,'now'));
 p.assignments[0].time='09:00';
 assert.throws(()=>applyPlan(t,[],options,p,'now'));
});
