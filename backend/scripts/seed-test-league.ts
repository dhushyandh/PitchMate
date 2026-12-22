/**
 * Isolated test-fixture generator for Pitchmate tournaments.
 * NEVER imported by production app code.
 *
 * Usage (dry-run preview — prints real 8-team schedule, points table & leaders):
 *   cd backend
 *   node --experimental-strip-types scripts/seed-test-league.ts
 *
 * Usage (publish to Supabase live_tournaments for a test organizer account):
 *   cd backend
 *   node --experimental-strip-types scripts/seed-test-league.ts --publish --owner-id=<AUTH_USER_UUID>
 *
 * Delete the test tournament later from Supabase SQL Editor:
 *   DELETE FROM public.live_tournaments WHERE name = 'Pitchmate Test League (8 Teams)';
 */

import {append, derive, type Match, type Side, type Team} from '../../shared/scoring-engine/index.ts';
import {
  createFixtureMatch,
  generateFixtures,
  nrrText,
  tournamentView,
  type FixtureEdit,
  type Tournament
} from '../../shared/tournament/index.ts';
import {createClient} from '@supabase/supabase-js';
import {createTournamentsRepository} from '../src/modules/tournaments/repository.ts';
import {LiveTournaments} from '../src/modules/tournaments/service.ts';

const TEST_TEAMS: {id: string; name: string; city: string; players: string[]}[] = [
  {
    id: 'test-team-01',
    name: 'Saidapet Super Kings',
    city: 'Saidapet',
    players: ['Arjun', 'Karthik', 'Dhushyandh', 'Vignesh', 'Praveen', 'Surya', 'Manoj', 'Deepak', 'Bala', 'Harish', 'Nikhil']
  },
  {
    id: 'test-team-02',
    name: 'Velachery Challengers',
    city: 'Velachery',
    players: ['Rohit', 'Santhosh', 'Dinesh', 'Kavin', 'Naveen', 'Ashwin', 'Saravanan', 'Pradeep', 'Murali', 'Lokesh', 'Gokul']
  },
  {
    id: 'test-team-03',
    name: 'Adyar Strikers',
    city: 'Adyar',
    players: ['Vikram', 'Ajay', 'Sriram', 'Teja', 'Ragul', 'Sathish', 'Uday', 'Kiran', 'Vishal', 'Mani', 'Anand']
  },
  {
    id: 'test-team-04',
    name: 'T Nagar Titans',
    city: 'T Nagar',
    players: ['Suresh', 'Mahesh', 'Ramesh', 'Ganesh', 'Yogesh', 'Rajesh', 'Varun', 'Tarun', 'Aravind', 'Shiva', 'Keshav']
  },
  {
    id: 'test-team-05',
    name: 'Guindy Royals',
    city: 'Guindy',
    players: ['Nitin', 'Pavan', 'Rohan', 'Sagar', 'Vivek', 'Akash', 'Dev', 'Rahul', 'Sumit', 'Mohit', 'Kunal']
  },
  {
    id: 'test-team-06',
    name: 'Tambaram Blazers',
    city: 'Tambaram',
    players: ['Bharath', 'Charan', 'Eshwar', 'Girish', 'Hemanth', 'Ishaan', 'Jeeva', 'Kishore', 'Madhan', 'Naresh', 'Omkar']
  },
  {
    id: 'test-team-07',
    name: 'Porur Panthers',
    city: 'Porur',
    players: ['Pranav', 'Raghav', 'Saketh', 'Tharun', 'Umesh', 'Vinay', 'Yash', 'Abhi', 'Chaitu', 'Deep', 'Faisal']
  },
  {
    id: 'test-team-08',
    name: 'OMR Warriors',
    city: 'OMR',
    players: ['Imran', 'Jafar', 'Kamal', 'Lalit', 'Madan', 'Nikhil K', 'Parth', 'Qasim', 'Rishi', 'Siddharth', 'Tanmay']
  }
];

const TIMES = ['09:30', '14:00', '16:30', '19:30'] as const;
const GROUNDS = ['Marina Ground A', 'Saidapet Turf', 'Adyar Oval', 'Guindy Sports Hub'] as const;

// Deterministic PRNG so test schedules & stats are reproducible.
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(baseDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function simulateInnings(
  match: Match,
  rand: () => number,
  maxBalls: number,
  idPrefix: string,
  seqStart: number,
  at: string
): {match: Match; seq: number} {
  let seq = seqStart;
  let state = derive(match);
  const battingSide: Side = state.innings.length === 0 ? match.config.battingFirst : state.batting;
  const batTeam = match.config.teams[battingSide];
  const bowlTeam = match.config.teams[battingSide === 0 ? 1 : 0];
  let nextBatterIdx = 2;
  let bowlerIdx = 0;

  if (state.phase === 'setup' || state.phase === 'innings-break') {
    match = append(
      match,
      {
        type: 'start',
        striker: batTeam.players[0],
        nonStriker: batTeam.players[1],
        bowler: bowlTeam.players[bowlTeam.players.length - 1]
      },
      `${idPrefix}-${seq++}`,
      at
    );
    state = derive(match);
  }

  let ballsBowled = 0;
  while (state.phase === 'scoring' && ballsBowled < maxBalls) {
    const cur = state.innings.at(-1)!;
    if (cur.vacancy) {
      const name = batTeam.players[nextBatterIdx++];
      if (!name) break;
      match = append(match, {type: 'new-batter', name}, `${idPrefix}-${seq++}`, at);
      state = derive(match);
      continue;
    }
    if (!cur.bowler) {
      bowlerIdx = (bowlerIdx + 1) % 5;
      let candidate = bowlTeam.players[bowlTeam.players.length - 1 - bowlerIdx];
      if (candidate === cur.lastBowler) {
        bowlerIdx = (bowlerIdx + 1) % 5;
        candidate = bowlTeam.players[bowlTeam.players.length - 1 - bowlerIdx];
      }
      match = append(match, {type: 'new-bowler', name: candidate}, `${idPrefix}-${seq++}`, at);
      state = derive(match);
      continue;
    }

    const r = rand();
    if (r < 0.06) {
      const kinds = ['bowled', 'caught', 'lbw', 'stumped'] as const;
      const dismissal = kinds[Math.floor(rand() * kinds.length)];
      match = append(match, {type: 'delivery', runs: 0, dismissal}, `${idPrefix}-${seq++}`, at);
      ballsBowled++;
    } else if (r < 0.1) {
      match = append(match, {type: 'delivery', runs: 0, extra: 'wide'}, `${idPrefix}-${seq++}`, at);
    } else if (r < 0.12) {
      match = append(match, {type: 'delivery', runs: 1, extra: 'no-ball'}, `${idPrefix}-${seq++}`, at);
    } else {
      const pool = [0, 0, 1, 1, 1, 2, 2, 4, 4, 6];
      const runs = pool[Math.floor(rand() * pool.length)];
      match = append(match, {type: 'delivery', runs}, `${idPrefix}-${seq++}`, at);
      ballsBowled++;
    }
    state = derive(match);
  }

  return {match, seq};
}

function buildTestLeague() {
  const rand = mulberry32(20261222);
  const startDate = '2026-12-20';
  const teams: Team[] = TEST_TEAMS.map(t => ({
    id: t.id,
    name: t.name,
    players: [...t.players],
    captain: t.players[0],
    keeper: t.players[1]
  }));

  const baseTournament: Tournament = {
    id: 'test-ppl-8',
    name: 'Pitchmate Test League (8 Teams)',
    format: 'league-final',
    teams,
    overs: 6,
    playersPerSide: 11,
    ground: 'Marina Ground A',
    createdAt: new Date(startDate + 'T08:00:00Z').toISOString(),
    edits: {}
  };

  const fixtures = generateFixtures(baseTournament);
  const edits: Record<string, FixtureEdit> = {};
  for (const f of fixtures) {
    if (f.stage === 'league') {
      const slot = Number(f.key.split('-')[1]) - 1;
      edits[f.key] = {
        date: addDaysIso(startDate, (f.round - 1) * 2),
        time: TIMES[slot % TIMES.length],
        ground: GROUNDS[slot % GROUNDS.length]
      };
    } else {
      edits[f.key] = {
        date: addDaysIso(startDate, 14),
        time: '19:30',
        ground: 'Marina Ground A'
      };
    }
  }
  // Mark one Round 4 fixture as No Result to test NR points & NRR handling.
  edits['L4-4'] = {...edits['L4-4'], noResult: true};

  const tournament: Tournament = {...baseTournament, edits};
  const matches: Match[] = [];

  for (const f of fixtures) {
    if (f.stage !== 'league') continue;
    if (edits[f.key]?.noResult) continue;

    // Rounds 1–5 completed; Round 6 match 1 live; rest upcoming.
    const shouldComplete = f.round <= 5;
    const shouldLive = f.key === 'L6-1';
    if (!shouldComplete && !shouldLive) continue;

    const at = new Date((edits[f.key]?.date ?? startDate) + 'T' + (edits[f.key]?.time ?? '09:30') + ':00Z').toISOString();
    const battingFirst: Side = rand() < 0.5 ? 0 : 1;
    let m = createFixtureMatch(tournament, matches, f.key, battingFirst, at);
    let seq = 1;

    // First innings
    const first = simulateInnings(m, rand, tournament.overs * 6, f.key, seq, at);
    m = first.match;
    seq = first.seq;

    // Second innings
    const secondMax = shouldLive ? 14 : tournament.overs * 6;
    const second = simulateInnings(m, rand, secondMax, f.key, seq, at);
    m = second.match;
    matches.push(m);
  }

  return {tournament, matches};
}

async function main() {
  const args = process.argv.slice(2);
  const publish = args.includes('--publish');
  const ownerArg = args.find(a => a.startsWith('--owner-id='));
  const ownerId = ownerArg?.split('=')[1]?.trim();

  const {tournament, matches} = buildTestLeague();
  const view = tournamentView(tournament, matches);

  console.log(`\n=== ${tournament.name} ===`);
  console.log(`Teams: ${tournament.teams.length} (11 players each = ${tournament.teams.length * 11} dummy players)`);
  console.log(`Format: League + Final | Overs: ${tournament.overs} | Fixtures: ${view.completed}/${view.total} resolved\n`);

  console.log('--- SCHEDULE (Rounds 1-7 + Final) ---');
  for (const f of view.fixtures) {
    const a = f.teams[0]?.name ?? (f.stage === 'final' ? 'League #1' : 'TBD');
    const b = f.teams[1]?.name ?? (f.stage === 'final' ? 'League #2' : 'TBD');
    const score = f.score?.innings.map(i => `${i.runs}/${i.wickets}`).join(' vs ') ?? '';
    console.log(
      `${f.key.padEnd(5)} | ${f.edit.date ?? 'TBD'} ${f.edit.time ?? ''} | ${f.status.padEnd(9)} | ${a} vs ${b}${score ? ` (${score})` : ''}`
    );
  }

  console.log('\n--- POINTS TABLE ---');
  console.log('#  Team                      P  W  L  T NR Pts   NRR');
  view.table.forEach((row, idx) => {
    console.log(
      `${String(idx + 1).padEnd(2)} ${row.team.name.padEnd(24)} ${String(row.played).padStart(2)} ${String(row.wins).padStart(2)} ${String(row.losses).padStart(2)} ${String(row.ties).padStart(2)} ${String(row.noResults).padStart(2)} ${String(row.points).padStart(3)} ${nrrText(row.nrr).padStart(7)}`
    );
  });

  const topBat = [...view.leaders].filter(l => l.batted).sort((a, b) => b.runs - a.runs).slice(0, 5);
  const topBowl = [...view.leaders].filter(l => l.bowled).sort((a, b) => b.wickets - a.wickets).slice(0, 5);
  console.log('\n--- TOP 5 RUN SCORERS ---');
  topBat.forEach((p, i) => console.log(`${i + 1}. ${p.name} (${p.team.name}) — ${p.runs} runs (${p.balls} balls, HS ${p.highScore})`));
  console.log('\n--- TOP 5 WICKET TAKERS ---');
  topBowl.forEach((p, i) => console.log(`${i + 1}. ${p.name} (${p.team.name}) — ${p.wickets} wkts (${p.conceded} runs)`));

  if (!publish) {
    console.log('\nDry run complete. Nothing was written to Supabase.');
    console.log('To publish to your Supabase test account, run:');
    console.log('  node --experimental-strip-types scripts/seed-test-league.ts --publish --owner-id=<AUTH_USER_UUID>');
    return;
  }

  if (!ownerId) {
    throw new Error('Pass --owner-id=<AUTH_USER_UUID> when using --publish.');
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in your environment.');
  }

  const client = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
  const live = new LiveTournaments(createTournamentsRepository(client), 'seed-pepper-placeholder-at-least-32-chars!!');
  const created = await live.publish(ownerId, tournament, matches);
  console.log(`\nPublished live test tournament! ID: ${created.id}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
