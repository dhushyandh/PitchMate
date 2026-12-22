import express, {type RequestHandler, type Router} from 'express';
import {clubPrefix} from '../../../../shared/cricket/types.ts';
import type {Collaboration} from '../matches/service.ts';
import type {Cricket} from '../players/service.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {
  confirmResultSchema,
  createInviteSchema,
  createMatchSchema,
  idSchema,
  joinMatchSchema,
  listMatchesQuerySchema
} from '../../schemas.ts';

export function createMatchesRouter(
  collab: Collaboration | null,
  cricket: Cricket | null,
  invitesLimiter: RequestHandler
): Router {
  const router = express.Router();
  const c = () => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    return collab;
  };
  const cr = () => {
    if (!cricket) throw new ApiError(503, 'Registered teams are not configured');
    return cricket;
  };

  router.post('/', async (req, res) => {
    const p = parse(createMatchSchema, req.body);
    const registered = p.config.teams.some(t => t.id.startsWith(clubPrefix));
    const prepared = registered
      ? await cr().prepareMatch(res.locals.userId, p.config, p.representativeSide)
      : {config: p.config, links: []};
    res.status(201).json(await c().create(res.locals.userId, prepared.config, p.representativeSide, prepared.links));
  });

  router.get('/', async (req, res) => {
    const p = parse(listMatchesQuerySchema, req.query);
    res.set('Cache-Control', 'no-store').json(await c().list(res.locals.userId, p.filter, p.offset, 20));
  });

  router.get('/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await c().read(parse(idSchema, req.params.id), res.locals.userId));
  });

  router.post('/:id/invitations', invitesLimiter, async (req, res) => {
    const p = parse(createInviteSchema, req.body);
    res
      .set('Cache-Control', 'no-store')
      .status(201)
      .json(await c().invite(parse(idSchema, req.params.id), res.locals.userId, p.kind, p.expectedVersion));
  });

  router.post('/:id/join', invitesLimiter, async (req, res) => {
    const p = parse(joinMatchSchema, req.body);
    res.json(await c().join(parse(idSchema, req.params.id), res.locals.userId, p.credential));
  });

  router.post('/:id/confirm-result', async (req, res) => {
    const p = parse(confirmResultSchema, req.body);
    res.json(await c().confirmResult(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion));
  });

  return router;
}
