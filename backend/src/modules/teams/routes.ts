import express, {type RequestHandler, type Router} from 'express';
import {z} from 'zod';
import type {Cricket} from '../players/service.ts';
import {ApiError, parse} from '../../core/errors.ts';
import {clubIdSchema, createTeamSchema, idSchema, teamCodeSchema} from '../../schemas.ts';

export function createTeamsRouter(cricket: Cricket | null, invitesLimiter: RequestHandler): Router {
  const router = express.Router();
  const cr = () => {
    if (!cricket) throw new ApiError(503, 'Registered teams are not configured');
    return cricket;
  };

  router.get('/', async (_req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().list(res.locals.userId))
  );
  router.post('/', async (req, res) =>
    res.status(201).json(await cr().create(res.locals.userId, parse(createTeamSchema, req.body).name))
  );
  router.post('/lookup', invitesLimiter, async (req, res) =>
    res.json(await cr().lookup(res.locals.userId, parse(teamCodeSchema, req.body).code))
  );
  router.post('/join', invitesLimiter, async (req, res) =>
    res.json(await cr().join(res.locals.userId, parse(teamCodeSchema, req.body).code))
  );
  router.get('/:id', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().team(res.locals.userId, parse(clubIdSchema, req.params.id)))
  );
  router.post('/:id/code', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().rotate(res.locals.userId, parse(clubIdSchema, req.params.id)))
  );
  router.post('/:id/delete', async (req,res) =>
    res.json(await cr().deleteTeam(res.locals.userId,parse(clubIdSchema,req.params.id)))
  );
  router.post('/:id/role',async(req,res)=>{
    const {role,memberId}=parse(z.object({role:z.enum(['captain','vice-captain','keeper']),memberId:idSchema.nullable()}).strict(),req.body);
    res.json(await cr().assign(res.locals.userId,parse(clubIdSchema,req.params.id),role,memberId));
  });
  router.post('/:id/transfer-owner',async(req,res)=>{
    const {memberId}=parse(z.object({memberId:idSchema}).strict(),req.body);
    res.json(await cr().transferOwner(res.locals.userId,parse(clubIdSchema,req.params.id),memberId));
  });
  router.get('/:id/stats',async(req,res)=>{
    res.set('Cache-Control','no-store').json(await cr().teamStats(res.locals.userId,parse(clubIdSchema,req.params.id)));
  });
  router.post('/:id/rename', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(await cr().rename(res.locals.userId, parse(clubIdSchema, req.params.id), parse(createTeamSchema, req.body).name))
  );
  router.post('/:id/remove-member', async (req, res) =>
    res
      .set('Cache-Control', 'no-store')
      .json(
        await cr().remove(
          res.locals.userId,
          parse(clubIdSchema, req.params.id),
          parse(z.object({memberId: idSchema}).strict(), req.body).memberId
        )
      )
  );
  router.post('/:id/leave', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().leave(res.locals.userId, parse(clubIdSchema, req.params.id)))
  );

  return router;
}
