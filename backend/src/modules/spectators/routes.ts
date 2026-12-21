import express, {type RequestHandler, type Router} from 'express';
import type {Collaboration} from '../../collaboration.ts';
import type {RealtimeBus} from '../../core/realtime.ts';
import {openSseStream} from '../../core/realtime.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {credentialSchema, idSchema} from '../../schemas.ts';

export function createSpectatorsRouter(
  collab: Collaboration | null,
  invitesLimiter: RequestHandler,
  realtimeBus?: RealtimeBus
): Router {
  const router = express.Router();

  router.get('/:id', invitesLimiter, async (req, res) => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    const c = credentialSchema.safeParse(req.header('X-Viewer-Credential'));
    if (!c.success) throw new ApiError(400, 'Viewer credential required');
    res.set('Cache-Control', 'no-store').json(await collab.viewer(parse(idSchema, req.params.id), c.data));
  });

  router.get('/:id/stream', invitesLimiter, async (req, res) => {
    if (!collab || !realtimeBus) throw new ApiError(503, 'Realtime stream unavailable');
    const rawCredential = req.header('X-Viewer-Credential') ?? (typeof req.query.credential === 'string' ? req.query.credential : undefined);
    const c = credentialSchema.safeParse(rawCredential);
    if (!c.success) throw new ApiError(400, 'Viewer credential required');
    const matchId = parse(idSchema, req.params.id);
    const snapshot = await collab.viewer(matchId, c.data);
    openSseStream(req, res, realtimeBus, `match:${matchId}`, {
      type: 'match',
      matchId,
      version: snapshot.version
    });
  });

  return router;
}
