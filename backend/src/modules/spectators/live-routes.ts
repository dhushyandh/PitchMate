import express, {type Router} from 'express';
import {z} from 'zod';
import {ApiError, parse} from '../../core/errors.ts';
import type {AppCache} from '../../core/cache.ts';
import {openSseStream, type RealtimeBus} from '../../core/realtime.ts';
import {uuidSchema} from '../../schemas.ts';
import {fixtureKeySchema, type LiveTournaments} from '../tournaments/service.ts';

const liveQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  tournamentId: uuidSchema.optional(),
  format: z.string().trim().max(40).optional(),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
  limit: z.coerce.number().int().min(1).max(25).default(20),
});

export function createLiveMatchesRouter(
  live: LiveTournaments | null,
  _appCache?: AppCache,
  realtimeBus?: RealtimeBus
): Router {
  const router = express.Router();
  const lt = () => {
    if (!live) throw new ApiError(503, 'Live matches are not configured');
    return live;
  };

  router.get('/', async (req, res) => {
    const p = parse(liveQuerySchema, req.query);
    res.set('Cache-Control', 'no-store').json(await lt().liveMatches(p));
  });

  router.get('/tournament/:tournamentId/:fixtureKey', async (req, res) => {
    const tournamentId = parse(uuidSchema, req.params.tournamentId);
    const fixtureKey = parse(fixtureKeySchema, req.params.fixtureKey);
    res.set('Cache-Control', 'no-store').json(await lt().publicMatch(tournamentId, fixtureKey));
  });

  router.get('/tournament/:tournamentId/:fixtureKey/stream', async (req, res) => {
    if (!realtimeBus) throw new ApiError(503, 'Realtime stream unavailable');
    const tournamentId = parse(uuidSchema, req.params.tournamentId);
    const fixtureKey = parse(fixtureKeySchema, req.params.fixtureKey);
    const snapshot = await lt().publicMatch(tournamentId, fixtureKey);
    openSseStream(req, res, realtimeBus, `tournament:${tournamentId}`, {
      type: 'live-match',
      tournamentId,
      fixtureKey,
      version: snapshot.version,
    });
  });

  return router;
}
