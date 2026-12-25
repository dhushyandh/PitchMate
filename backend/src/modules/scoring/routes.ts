import express, {type Router} from 'express';
import type {Collaboration} from '../matches/service.ts';
import type {AppCache} from '../../core/cache.ts';
import type {RealtimeBus} from '../../core/realtime.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {
  authorityReasonSchema,
  changeSchema,
  emergencyTakeoverSchema,
  idSchema,
  replaceRepSchema,
  revokeInviteSchema,
  submissionSchema,
  transferRespondSchema,
  undoSchema
} from '../../schemas.ts';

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

  router.post('/:id/invitations/revoke', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(revokeInviteSchema, req.body);
    const result = await c().revokeInvite(id, res.locals.userId, p.kind, p.expectedVersion, p.reason);
    await notifyMatch(id, 'invite-revoked', result.version);
    res.json(result);
  });

  router.post('/:id/authority/request', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(authorityReasonSchema, req.body);
    const result = await c().requestAccess(id, res.locals.userId, p.expectedVersion, p.scoringEpoch, p.reason);
    await notifyMatch(id, 'access-requested', result.version);
    res.json(result);
  });

  router.post('/:id/authority/transfer', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(authorityReasonSchema, req.body);
    const result = await c().requestTransfer(id, res.locals.userId, p.expectedVersion, p.scoringEpoch, p.reason);
    await notifyMatch(id, 'transfer-request', result.version);
    res.json(result);
  });

  router.post('/:id/authority/respond', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(transferRespondSchema, req.body);
    const result = await c().respondTransfer(id, res.locals.userId, p.expectedVersion, p.scoringEpoch, p.accept, p.reason);
    await notifyMatch(id, p.accept ? 'transfer-accepted' : 'transfer-declined', result.version);
    res.json(result);
  });

  router.post('/:id/authority/takeover', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(emergencyTakeoverSchema, req.body);
    const result = await c().emergencyTakeover(id, res.locals.userId, p.expectedVersion, p.scoringEpoch, p.reason, p.acknowledged);
    await notifyMatch(id, 'emergency-takeover', result.version);
    res.json(result);
  });

  router.post('/:id/authority/leave', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(authorityReasonSchema, req.body);
    const result = await c().leaveMatch(id, res.locals.userId, p.expectedVersion, p.scoringEpoch, p.reason);
    await notifyMatch(id, 'leave', result.version);
    res.json(result);
  });

  router.post('/:id/authority/replace', async (req, res) => {
    const id = parse(idSchema, req.params.id);
    const p = parse(replaceRepSchema, req.body);
    const result = await c().replaceRepresentative(id, res.locals.userId, p.side, p.expectedVersion, p.scoringEpoch, p.reason);
    await notifyMatch(id, 'representative-replaced', result.version);
    res.json(result);
  });

  return router;
}
