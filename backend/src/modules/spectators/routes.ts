import express, {type RequestHandler, type Router} from 'express';
import type {Collaboration} from '../../collaboration.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {credentialSchema, idSchema} from '../../schemas.ts';

export function createSpectatorsRouter(collab: Collaboration | null, invitesLimiter: RequestHandler): Router {
  const router = express.Router();

  router.get('/:id', invitesLimiter, async (req, res) => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    const c = credentialSchema.safeParse(req.header('X-Viewer-Credential'));
    if (!c.success) throw new ApiError(400, 'Viewer credential required');
    res.set('Cache-Control', 'no-store').json(await collab.viewer(parse(idSchema, req.params.id), c.data));
  });

  return router;
}
