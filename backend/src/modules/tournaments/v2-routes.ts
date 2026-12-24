import express, { type Router } from 'express';
import { z } from 'zod';
import { FORMAT_SPECS, MATCH_PRESETS } from '../../../../shared/tournament/formats.ts';
import { autoScheduleFixtures } from '../../../../shared/tournament/scheduler.ts';
import { suggestTournamentAwards } from '../../../../shared/tournament/awards.ts';
import { generateFixtures, type Format, type Tournament } from '../../../../shared/tournament/index.ts';
import { parse } from '../../core/errors.ts';

const previewSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).default('preview'),
  name: z.string().min(1).max(70).default('Preview'),
  format: z.enum(['league', 'league-final', 'league-playoffs', 'league-semis', 'knockout']),
  teamCount: z.number().int().min(2).max(64),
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
  ).max(256),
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

/**
 * Pure, stateless V2 tournament planning endpoints.
 * Keeps existing /api/v1/live-tournaments routes untouched for full backward compatibility.
 */
export function createTournamentV2Router(): Router {
  const router = express.Router();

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
    const maxTeams = body.format === 'knockout' ? 64 : 16;
    if (body.teamCount > maxTeams) {
      res.status(400).json({
        code: 'TEAM_LIMIT_EXCEEDED',
        message: `${body.format} supports up to ${maxTeams} teams in preview mode.`,
      });
      return;
    }
    const stub: Tournament = {
      id: body.id,
      name: body.name,
      format: body.format as Format,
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
    const fixtures = generateFixtures(stub);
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

  return router;
}
