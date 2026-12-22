import express, {type Router} from 'express';
import type {Cricket} from '../players/service.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {profileSchema} from '../../schemas.ts';

export function createPlayersRouter(cricket: Cricket | null): Router {
  const router = express.Router();
  const cr = () => {
    if (!cricket) throw new ApiError(503, 'Registered teams are not configured');
    return cricket;
  };

  router.get('/profile', async (_req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().profile(res.locals.userId))
  );
  router.put('/profile', async (req, res) =>
    res.json(await cr().save(res.locals.userId, parse(profileSchema, req.body)))
  );

  return router;
}
