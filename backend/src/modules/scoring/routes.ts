import express, {type Router} from 'express';
import type {Collaboration} from '../../collaboration.ts';
import type {AppCache} from '../../core/cache.ts';
import type {RealtimeBus} from '../../core/realtime.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {changeSchema, idSchema, submissionSchema, undoSchema} from '../../schemas.ts';

export function createScoringRouter(
  collab: Collaboration | null,
  appCache?: AppCache,
  realtimeBus?: RealtimeBus
): Router {
  const router = express.Router();
  const c = () => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    return collab;
  };
  const notifyMatch = async (id: string, kind: string, version: number) => {
    if (appCache) await appCache.invalidate(`public:match:${id}`);
    if (realtimeBus) {
      realtimeBus.publish(`match:${id}`, 'update', {
        type: 'match',
        matchId: id,
        kind,
        version,
        at: new Date().toISOString()
      });
    }
  };

  router.post('/:id/events', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(submissionSchema, req.body);
    const result = await c().event(id, res.locals.userId, p);
    await notifyMatch(id, 'event', result.version);
    res.json(result);
  });

  router.post('/:id/undo', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(undoSchema, req.body);
    const result = await c().undoLast(id, res.locals.userId, p);
    await notifyMatch(id, 'undo', result.version);
    res.json(result);
  });

  router.post('/:id/confirm-innings', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(changeSchema, req.body);
    const result = await c().confirmInnings(id, res.locals.userId, p.expectedVersion, p.scoringEpoch);
    await notifyMatch(id, 'innings-confirmed', result.version);
    res.json(result);
  });

  router.post('/:id/fallback-scorer', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(changeSchema, req.body);
    const result = await c().fallback(id, res.locals.userId, p.expectedVersion, p.scoringEpoch);
    await notifyMatch(id, 'fallback-scorer', result.version);
    res.json(result);
  });

  return router;
}
