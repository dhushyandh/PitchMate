import type { LiveTournaments } from './service.ts';
import express, { type Router } from 'express';
import { z } from 'zod';
import { FORMAT_SPECS, MATCH_PRESETS } from '../../../../shared/tournament/formats.ts';
import { ABSOLUTE_MAX_FIXTURES, ABSOLUTE_MAX_TEAMS, getFormatLimit } from '../../../../shared/tournament/limits.ts';
import { hasPermission, type TournamentPermission, type TournamentRole } from '../../../../shared/tournament/lifecycle.ts';
import { autoScheduleFixtures } from '../../../../shared/tournament/scheduler.ts';
import { suggestTournamentAwards } from '../../../../shared/tournament/awards.ts';
import { generateFixtures, type Format, type Tournament } from '../../../../shared/tournament/index.ts';
import { ApiError, parse } from '../../core/errors.ts';
import { uuidSchema } from '../../schemas.ts';
import type { TournamentV2Repository } from './v2-repository.ts';

const previewSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).default('preview'),
  name: z.string().min(1).max(70).default('Preview'),
  format: z.enum(['league', 'double-round-robin', 'league-final', 'league-playoffs', 'league-semis', 'knockout', 'group-knockout']),
  teamCount: z.number().int().min(2).max(ABSOLUTE_MAX_TEAMS),
  groupCount: z.number().int().min(2).max(16).optional(),
  overs: z.number().int().min(1).max(100).default(10),
});

const schedulePreviewSchema = z.object({
  fixtures: z.array(
    z.object({
      key: z.string().min(1).max(40),
      round: z.number().int().min(1).max(100),
      status: z.enum(['waiting', 'ready', 'live', 'completed', 'no-result', 'bye', 'tie-break', 'review']).default('ready'),
      teamIds: z.tuple([z.string().nullable(), z.string().nullable()]),
    })
  ).max(ABSOLUTE_MAX_FIXTURES),
  venues: z.array(
    z.object({
      id: z.string().min(1).max(64),
      name: z.string().min(1).max(120),
      location: z.string().max(200).optional(),
      openMinutes: z.number().int().min(0).max(1439).default(480),
      closeMinutes: z.number().int().min(1).max(1440).default(1320),
      unavailableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60).optional(),
    })
  ).min(1).max(24),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  matchDurationMinutes: z.number().int().min(30).max(600).default(120),
  bufferMinutes: z.number().int().min(0).max(180).default(30),
  minTeamRestMinutes: z.number().int().min(0).max(720).default(60),
  maxMatchesPerTeamPerDay: z.number().int().min(1).max(5).default(1),
});

const leaderSchema = z.object({
  key: z.string().min(1).max(250),
  team: z.object({ id: z.string().min(1).max(100), name: z.string().min(1).max(100), players: z.array(z.string()).default([]) }),
  name: z.string().min(1).max(100),
  matches: z.number().int().min(0),
  runs: z.number().int().min(0),
  balls: z.number().int().min(0),
  highScore: z.number().int().min(0),
  fours: z.number().int().min(0),
  sixes: z.number().int().min(0),
  wickets: z.number().int().min(0),
  bowledBalls: z.number().int().min(0),
  conceded: z.number().int().min(0),
  batted: z.boolean(),
  bowled: z.boolean(),
});

const awardsSuggestSchema = z.object({
  leaders: z.array(leaderSchema).max(1000),
  minBallsForSR: z.number().int().min(1).max(300).optional(),
  minOversForEconomy: z.number().int().min(1).max(50).optional(),
});

const createVenueSchema = z.object({
  name: z.string().trim().min(1).max(120),
  location: z.string().trim().max(200).default(''),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  open_minutes: z.number().int().min(0).max(1439).default(480),
  close_minutes: z.number().int().min(1).max(1440).default(1320),
  unavailable_dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60).default([]),
}).refine((v) => v.close_minutes > v.open_minutes, { message: 'Closing time must be after opening time.' });

const upsertMemberSchema = z.object({
  userId: uuidSchema,
  role: z.enum(['ADMIN', 'SCORER', 'UMPIRE', 'TEAM_MANAGER', 'PLAYER', 'VIEWER']),
});

const confirmAwardSchema = z.object({
  awardId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  playerKey: z.string().min(1).max(250),
  playerName: z.string().trim().min(1).max(120),
  teamName: z.string().trim().min(1).max(120),
  valueLabel: z.string().trim().max(80),
  isOverride: z.boolean().default(false),
  reason: z.string().trim().max(300).default(''),
});

const announcementSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(1000),
  visibility: z.enum(['public', 'participants', 'organizers']).default('public'),
});

/**
 * Tournament Management V2 routes mounted at /api/v1/tournaments.
 * Preserves existing /api/v1/live-tournaments routes untouched.
 */
export function createTournamentV2Router(v2Repo?: TournamentV2Repository | null, live?: Pick<LiveTournaments,'awardLeaders'> | null): Router {
  const router = express.Router();

  const repo = () => {
    if (!v2Repo) throw new ApiError(503, 'Tournament V2 persistence is not configured');
    return v2Repo;
  };

  const requireRole = async (tournamentId: string, userId: string, permission: TournamentPermission): Promise<TournamentRole> => {
    const role = await repo().getRole(tournamentId, userId);
    if (!role) throw new ApiError(404, 'Tournament not found');
    if (!hasPermission(role, permission)) {
      throw new ApiError(403, `Role ${role} cannot ${permission.replace(/_/g, ' ')}.`);
    }
    return role;
  };

  // --- Planning & Format Metadata ---
  router.get('/formats', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json({
      formats: FORMAT_SPECS.map((f) => ({
        id: f.id,
        label: f.label,
        shortLabel: f.shortLabel,
        description: f.description,
        minTeams: f.minTeams,
        maxTeams: f.maxTeams,
        supportedInCurrentEngine: f.supportedInCurrentEngine,
        qualificationNote: f.qualificationNote,
      })),
      presets: MATCH_PRESETS,
    });
  });

  router.post('/fixtures/preview', (req, res) => {
    const body = parse(previewSchema, req.body);
    const limit = getFormatLimit(body.format as Format);
    if (body.teamCount < limit.minTeams || body.teamCount > limit.maxTeams) {
      res.status(400).json({
        code: 'TEAM_LIMIT_EXCEEDED',
        message: `${body.format} supports between ${limit.minTeams} and ${limit.maxTeams} teams.`,
      });
      return;
    }
    const stub: Tournament = {
      id: body.id,
      name: body.name,
      format: body.format as Format,
      groupCount: body.groupCount,
      overs: body.overs,
      playersPerSide: 11,
      ground: '',
      createdAt: new Date().toISOString(),
      edits: {},
      teams: Array.from({ length: body.teamCount }, (_, idx) => ({
        id: `team-${idx + 1}`,
        name: `Team ${idx + 1}`,
        players: [],
      })),
    };
    if(body.groupCount!==undefined && (body.format!=='group-knockout'||body.groupCount*2>body.teamCount)){
      res.status(400).json({code:'GROUP_COUNT',message:'Each group needs two teams.'});return;
    }
    const fixtures = generateFixtures(stub);
    if(fixtures.length>limit.maxFixtures){res.status(400).json({code:'FIXTURE_LIMIT',message:'Increase the number of groups.'});return;}
    res.json({
      format: body.format,
      teamCount: body.teamCount,
      totalFixtures: fixtures.length,
      rounds: fixtures.reduce((max, f) => Math.max(max, f.round), 0),
      fixtures,
    });
  });

  router.post('/schedule/preview', (req, res) => {
    const body = parse(schedulePreviewSchema, req.body);
    const result = autoScheduleFixtures({
      fixtures: body.fixtures.map((f) => ({
        key: f.key,
        round: f.round,
        status: f.status,
        teams: [
          f.teamIds[0] ? { id: f.teamIds[0], name: f.teamIds[0], players: [] } : undefined,
          f.teamIds[1] ? { id: f.teamIds[1], name: f.teamIds[1], players: [] } : undefined,
        ],
      })),
      venues: body.venues,
      startDate: body.startDate,
      matchDurationMinutes: body.matchDurationMinutes,
      bufferMinutes: body.bufferMinutes,
      minTeamRestMinutes: body.minTeamRestMinutes,
      maxMatchesPerTeamPerDay: body.maxMatchesPerTeamPerDay,
    });
    res.json(result);
  });

  router.post('/awards/suggest', (req, res) => {
    const body = parse(awardsSuggestSchema, req.body);
    const awards = suggestTournamentAwards(body.leaders, {
      minBallsForSR: body.minBallsForSR,
      minOversForEconomy: body.minOversForEconomy,
    });
    res.json({ awards });
  });

  // --- Followed Tournaments ---
  router.get('/following', async (_req, res) => {
    const ids = await repo().listFollowedIds(res.locals.userId);
    res.set('Cache-Control', 'no-store').json({ tournamentIds: ids });
  });

  router.post('/:id/follow', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id,res.locals.userId,'view_public');
    await repo().follow(id, res.locals.userId);
    res.json({ following: true, tournamentId: id });
  });

  router.delete('/:id/follow', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await repo().unfollow(id, res.locals.userId);
    res.json({ following: false, tournamentId: id });
  });

  // --- Persistent Venues ---
  router.get('/:id/venues', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'view_public');
    res.set('Cache-Control', 'no-store').json({ venues: await repo().listVenues(id) });
  });

  router.post('/:id/venues', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'edit_fixtures');
    const body = parse(createVenueSchema, req.body);
    const venue = await repo().createVenue({ tournament_id: id, ...body });
    await repo().logActivity({ tournament_id: id, actor_id: res.locals.userId, action: 'venue_added', reason: venue.name, metadata: { venueId: venue.id } });
    res.status(201).json(venue);
  });

  router.delete('/:id/venues/:venueId', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const venueId = parse(uuidSchema, req.params.venueId);
    await requireRole(id, res.locals.userId, 'edit_fixtures');
    const deleted = await repo().deleteVenue(id, venueId);
    if (!deleted) throw new ApiError(404, 'Venue not found');
    await repo().logActivity({ tournament_id: id, actor_id: res.locals.userId, action: 'venue_removed', reason: '', metadata: { venueId } });
    res.json({ deleted: true });
  });

  // --- RBAC Members ---
  router.get('/:id/members', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'edit_tournament');
    res.set('Cache-Control', 'no-store').json({ members: await repo().listMembers(id) });
  });

  router.post('/:id/members', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const actor=await requireRole(id, res.locals.userId, 'assign_scorers');
    const body = parse(upsertMemberSchema, req.body);
    const target=await repo().getRole(id,body.userId);
    if(target==='OWNER'||(actor!=='OWNER'&&(target==='ADMIN'||body.role==='ADMIN')))throw new ApiError(403,'Only the owner can manage administrators.');
    const member = await repo().upsertMember({
      tournament_id: id,
      user_id: body.userId,
      role: body.role,
      invited_by: res.locals.userId,
    });
    await repo().logActivity({ tournament_id: id, actor_id: res.locals.userId, action: 'member_role_updated', reason: body.role, metadata: { targetUserId: body.userId } });
    res.status(201).json(member);
  });

  router.delete('/:id/members/:userId', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const targetUserId = parse(uuidSchema, req.params.userId);
    const actor=await requireRole(id, res.locals.userId, 'assign_scorers');
    const target=await repo().getRole(id,targetUserId);
    if(target==='OWNER'||(actor!=='OWNER'&&target==='ADMIN'))throw new ApiError(403,'Cannot remove this member.');
    const removed = await repo().removeMember(id, targetUserId);
    if (!removed) throw new ApiError(404, 'Member not found');
    await repo().logActivity({ tournament_id: id, actor_id: res.locals.userId, action: 'member_removed', reason: '', metadata: { targetUserId } });
    res.json({ removed: true });
  });

  // --- Confirmed Awards ---
  router.get('/:id/awards', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const role=await requireRole(id,res.locals.userId,'view_public');
    const awards=await repo().listAwards(id);
    const manage=hasPermission(role,'manage_awards');
    const suggestions=manage&&live?suggestTournamentAwards(await live.awardLeaders(id)):[];
    res.set('Cache-Control','no-store').json({awards:manage?awards:awards.map(({title,player_name,team_name,value_label})=>({title,player_name,team_name,value_label})),suggestions});
  });

  router.post('/:id/awards', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'manage_awards');
    const body = parse(confirmAwardSchema, req.body);
    if (body.isOverride && body.reason.length < 3) {
      throw new ApiError(400, 'Provide a short reason when overriding an automatic award.');
    }
    if(!live)throw new ApiError(503,'Scorecards unavailable');
    const leaders=await live.awardLeaders(id);
    const suggestion=suggestTournamentAwards(leaders).find(a=>a.id===body.awardId);
    const player=leaders.find(p=>p.key===body.playerKey);
    if(!suggestion||suggestion.title!==body.title||!player||player.name!==body.playerName||player.team.name!==body.teamName||
      (!body.isOverride&&(suggestion.winner?.playerKey!==body.playerKey||suggestion.winner.valueLabel!==body.valueLabel))){
      throw new ApiError(409,'The scorecard or award changed. Refresh before confirming.');
    }
    const award = await repo().upsertAward({
      tournament_id: id,
      award_id: body.awardId,
      title: body.title,
      player_key: body.playerKey,
      player_name: body.playerName,
      team_name: body.teamName,
      value_label: body.valueLabel,
      is_override: body.isOverride,
      reason: body.reason,
      confirmed_by: res.locals.userId,
    });
    await repo().logActivity({
      tournament_id: id,
      actor_id: res.locals.userId,
      action: body.isOverride ? 'award_overridden' : 'award_confirmed',
      reason: body.reason || body.title,
      metadata: { awardId: body.awardId, playerName: body.playerName },
    });
    res.status(201).json(award);
  });

  // --- Announcements ---
  router.get('/:id/announcements', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const role = await requireRole(id,res.locals.userId,'view_public');
    const visibilities: ('public' | 'participants' | 'organizers')[] =
      role && hasPermission(role, 'edit_tournament')
        ? ['public', 'participants', 'organizers']
        : role!=='VIEWER'
          ? ['public', 'participants']
          : ['public'];
    const announcements=await repo().listAnnouncements(id,visibilities);
    res.set('Cache-Control','no-store').json({role,announcements:hasPermission(role,'edit_tournament')?announcements:announcements.map(({id,title,body,visibility,created_at})=>({id,title,body,visibility,created_at}))});
  });

  router.post('/:id/announcements', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'edit_tournament');
    const body = parse(announcementSchema, req.body);
    const row = await repo().createAnnouncement({
      tournament_id: id,
      author_id: res.locals.userId,
      ...body,
    });
    await repo().logActivity({ tournament_id: id, actor_id: res.locals.userId, action: 'announcement_posted', reason: body.title, metadata: { announcementId: row.id } });
    res.status(201).json(row);
  });

  router.delete('/:id/announcements/:announcementId', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const announcementId = parse(uuidSchema, req.params.announcementId);
    await requireRole(id, res.locals.userId, 'edit_tournament');
    const deleted = await repo().deleteAnnouncement(id, announcementId);
    if (!deleted) throw new ApiError(404, 'Announcement not found');
    res.json({ deleted: true });
  });

  // --- Activity Logs ---
  router.get('/:id/activity', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    await requireRole(id, res.locals.userId, 'edit_tournament');
    const limit = parse(z.coerce.number().int().min(1).max(100).default(50), req.query.limit);
    res.set('Cache-Control', 'no-store').json({ activity: await repo().listActivity(id, limit) });
  });

  return router;
}
