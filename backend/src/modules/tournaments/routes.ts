import {openSchema,applySchema,controlSchema,withdrawSchema} from './control.ts';
import express, {type RequestHandler, type Router} from 'express';
import {z} from 'zod';
import {
  fixtureKeySchema,
  liveEditSchema,
  liveEventSchema,
  liveJoinSchema,
  liveStartSchema,
  liveUndoSchema,
  liveVisibilitySchema,
  publishSchema,
  type LiveTournaments
} from '../tournaments/service.ts';
import type {AppCache} from '../../core/cache.ts';
import type {RealtimeBus} from '../../core/realtime.ts';
import {openSseStream} from '../../core/realtime.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {uuidSchema} from '../../schemas.ts';

const PUBLIC_TOURNAMENT_TTL_MS = 4_000;
const tournamentCacheKey = (id: string) => `public:tournament:${id}`;

export function createTournamentsRouter(
  live: LiveTournaments | null,
  invitesLimiter: RequestHandler,
  appCache?: AppCache,
  realtimeBus?: RealtimeBus
): Router {
  const router = express.Router();
  const lt = () => {
    if (!live) throw new ApiError(503, 'Live tournaments are not configured');
    return live;
  };
  const invalidate = async (id: string, kind = 'update') => {
    if (appCache) await appCache.invalidate(tournamentCacheKey(id));
    if (realtimeBus) {
      realtimeBus.publish(`tournament:${id}`, 'update', {
        type: 'tournament',
        tournamentId: id,
        kind,
        at: new Date().toISOString()
      });
    }
  };

  router.get('/', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await lt().list(res.locals.userId, parse(z.coerce.number().int().min(0).max(100000).default(0), req.query.offset)))
  );
  router.post('/', express.json({limit: '2mb'}), async (req, res) => {
    const p = parse(publishSchema, req.body);
    res.set('Cache-Control', 'no-store').status(201).json(await lt().publish(res.locals.userId, p.tournament, p.matches,p.listed));
  });
  router.post('/open',invitesLimiter,async(req,res)=>{
    res.status(201).json(await lt().open(res.locals.userId,parse(openSchema,req.body)));
  });
  router.get('/:id/applications',async(req,res)=>{
    res.set('Cache-Control','no-store').json(await lt().applications(parse(uuidSchema,req.params.id),res.locals.userId));
  });
  router.post('/:id/apply',invitesLimiter,async(req,res)=>{
    const id=parse(uuidSchema,req.params.id);
    const result=await lt().apply(id,res.locals.userId,parse(applySchema,req.body));
    await invalidate(id);res.json(result);
  });
  router.post('/:id/applications/withdraw',async(req,res)=>{
    const id=parse(uuidSchema,req.params.id);
    const result=await lt().withdraw(id,res.locals.userId,parse(withdrawSchema,req.body).team);
    await invalidate(id);res.json(result);
  });
  router.post('/:id/manage',async(req,res)=>{
    const id=parse(uuidSchema,req.params.id);
    const result=await lt().manage(id,res.locals.userId,parse(controlSchema,req.body));
    await invalidate(id);res.json(result);
  });
  router.get('/:id', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await lt().read(parse(uuidSchema, req.params.id), res.locals.userId))
  );
  router.post('/:id/visibility', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const p = parse(liveVisibilitySchema, req.body);
    const result = await lt().visibility(id, res.locals.userId, p.revision, p.published);
    await invalidate(id,'visibility');
    res.json(result);
  });

  const fixturePath = '/:id/fixtures/:fixture';
  router.post(fixturePath + '/invite', invitesLimiter, async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await lt().invite(parse(uuidSchema, req.params.id), parse(fixtureKeySchema, req.params.fixture), res.locals.userId))
  );
  router.post(fixturePath + '/join', invitesLimiter, async (req, res) =>
    res.json(
      await lt().join(
        parse(uuidSchema, req.params.id),
        parse(fixtureKeySchema, req.params.fixture),
        res.locals.userId,
        parse(liveJoinSchema, req.body).code
      )
    )
  );
  router.post(fixturePath + '/revoke', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const result = await lt().revoke(id, parse(fixtureKeySchema, req.params.fixture), res.locals.userId);
    await invalidate(id);
    res.json(result);
  });
  router.post(fixturePath + '/configure', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const result = await lt().configure(id, parse(fixtureKeySchema, req.params.fixture), res.locals.userId, parse(liveEditSchema, req.body));
    await invalidate(id);
    res.json(result);
  });
  router.post(fixturePath + '/start', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const p = parse(liveStartSchema, req.body);
    const result = await lt().start(id, parse(fixtureKeySchema, req.params.fixture), res.locals.userId, p.version, p.battingFirst,p.lineups);
    await invalidate(id);
    res.json(result);
  });
  router.get(fixturePath + '/match', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await lt().match(parse(uuidSchema, req.params.id), parse(fixtureKeySchema, req.params.fixture), res.locals.userId))
  );
  router.post(fixturePath + '/events', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const result = await lt().event(id, parse(fixtureKeySchema, req.params.fixture), res.locals.userId, parse(liveEventSchema, req.body));
    await invalidate(id);
    res.json(result);
  });
  router.post(fixturePath + '/undo', async (req, res) => {
    const id = parse(uuidSchema, req.params.id);
    const result = await lt().undo(id, parse(fixtureKeySchema, req.params.fixture), res.locals.userId, parse(liveUndoSchema, req.body));
    await invalidate(id);
    res.json(result);
  });

  return router;
}

export function createPublicTournamentsRouter(
  live: LiveTournaments | null,
  appCache?: AppCache,
  realtimeBus?: RealtimeBus
): Router {
  const router = express.Router();
  router.get('/',async(req,res)=>{
    if(!live)throw new ApiError(503,'Live tournaments unavailable');
    res.set('Cache-Control','no-store').json(await live.discover(parse(z.coerce.number().int().min(0).max(100000).default(0),req.query.offset)));
  });
  router.get('/:id', async (req, res) => {
    if (!live) throw new ApiError(503, 'Live tournaments are not configured');
    const id = parse(uuidSchema, req.params.id);
    await live.ensurePublic(id);
    const data = appCache
      ? await appCache.getOrSet(tournamentCacheKey(id), PUBLIC_TOURNAMENT_TTL_MS, () => live.public(id))
      : await live.public(id);
    res.set('Cache-Control', 'no-store').json(data);
  });
  router.get('/:id/stream', async (req, res) => {
    if (!live || !realtimeBus) throw new ApiError(503, 'Realtime stream unavailable');
    const id = parse(uuidSchema, req.params.id);
    await live.ensurePublic(id);
    const data = appCache
      ? await appCache.getOrSet(tournamentCacheKey(id), PUBLIC_TOURNAMENT_TTL_MS, () => live.public(id))
      : await live.public(id);
    openSseStream(req, res, realtimeBus, `tournament:${id}`, {
      type: 'tournament',
      tournamentId: id,
      revision: (data as {revision?: number}).revision ?? 0
    });
  });
  return router;
}
