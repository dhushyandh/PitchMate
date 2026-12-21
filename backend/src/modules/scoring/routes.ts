import express, {type Router} from 'express';
import type {Collaboration} from '../../collaboration.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {changeSchema, idSchema, submissionSchema, undoSchema} from '../../schemas.ts';

export function createScoringRouter(collab: Collaboration | null): Router {
  const router = express.Router();
  const c = () => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    return collab;
  };

  router.post('/:id/events', async (req, res) => {
    const p = parse(submissionSchema, req.body);
    res.json(await c().event(parse(idSchema, req.params.id), res.locals.userId, p));
  });

  router.post('/:id/undo', async (req, res) => {
    const p = parse(undoSchema, req.body);
    res.json(await c().undoLast(parse(idSchema, req.params.id), res.locals.userId, p));
  });

  router.post('/:id/confirm-innings', async (req, res) => {
    const p = parse(changeSchema, req.body);
    res.json(
      await c().confirmInnings(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion, p.scoringEpoch)
    );
  });

  router.post('/:id/fallback-scorer', async (req, res) => {
    const p = parse(changeSchema, req.body);
    res.json(
      await c().fallback(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion, p.scoringEpoch)
    );
  });

  return router;
}
