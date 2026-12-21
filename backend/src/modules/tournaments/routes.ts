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
} from '../../live-tournament.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {uuidSchema} from '../../schemas.ts';

export function createTournamentsRouter(live: LiveTournaments | null, invitesLimiter: RequestHandler): Router {
  const router = express.Router();
  const lt = () => {
    if (!live) throw new ApiError(503, 'Live tournaments are not configured');
    return live;
  };

  router.get('/', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await lt().list(res.locals.userId, parse(z.coerce.number().int().min(0).max(100000).default(0), req.query.offset)))
  );
  router.post('/', express.json({limit: '2mb'}), async (req, res) => {
    const p = parse(publishSchema, req.body);
    res.set('Cache-Control', 'no-store').status(201).json(await lt().publish(res.locals.userId, p.tournament, p.matches));
  });
  router.get('/:id', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await lt().read(parse(uuidSchema, req.params.id), res.locals.userId))
  );
  router.post('/:id/visibility', async (req, res) => {
    const p = parse(liveVisibilitySchema, req.body);
    res.json(await lt().visibility(parse(uuidSchema, req.params.id), res.locals.userId, p.revision, p.published));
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
  router.post(fixturePath + '/revoke', async (req, res) =>
    res.json(await lt().revoke(parse(uuidSchema, req.params.id), parse(fixtureKeySchema, req.params.fixture), res.locals.userId))
  );
  router.post(fixturePath + '/configure', async (req, res) =>
    res.json(
      await lt().configure(
        parse(uuidSchema, req.params.id),
        parse(fixtureKeySchema, req.params.fixture),
        res.locals.userId,
        parse(liveEditSchema, req.body)
      )
    )
  );
  router.post(fixturePath + '/start', async (req, res) => {
    const p = parse(liveStartSchema, req.body);
    res.json(
      await lt().start(
        parse(uuidSchema, req.params.id),
        parse(fixtureKeySchema, req.params.fixture),
        res.locals.userId,
        p.version,
        p.battingFirst
      )
    );
  });
  router.get(fixturePath + '/match', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await lt().match(parse(uuidSchema, req.params.id), parse(fixtureKeySchema, req.params.fixture), res.locals.userId))
  );
  router.post(fixturePath + '/events', async (req, res) =>
    res.json(
      await lt().event(
        parse(uuidSchema, req.params.id),
        parse(fixtureKeySchema, req.params.fixture),
        res.locals.userId,
        parse(liveEventSchema, req.body)
      )
    )
  );
  router.post(fixturePath + '/undo', async (req, res) =>
    res.json(
      await lt().undo(
        parse(uuidSchema, req.params.id),
        parse(fixtureKeySchema, req.params.fixture),
        res.locals.userId,
        parse(liveUndoSchema, req.body)
      )
    )
  );

  return router;
}

export function createPublicTournamentsRouter(live: LiveTournaments | null): Router {
  const router = express.Router();
  router.get('/:id', async (req, res) => {
    if (!live) throw new ApiError(503, 'Live tournaments are not configured');
    res.set('Cache-Control', 'no-store').json(await live.public(parse(uuidSchema, req.params.id)));
  });
  return router;
}
