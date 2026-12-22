import express from 'express';
import {z} from 'zod';
import {ApiError,parse} from '../../core/errors.ts';
import type {AccountRepository} from './repository.ts';
export function createAccountRouter(repo:AccountRepository|null){
 const router=express.Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
 router.get('/deletion',async(_req,res)=>{if(!repo)throw new ApiError(503,'Account service unavailable');res.json({request:await repo.status(res.locals.userId)})});
 router.post('/deletion',async(req,res)=>{if(!repo)throw new ApiError(503,'Account service unavailable');parse(z.object({confirm:z.literal('DELETE')}).strict(),req.body);res.status(202).json({request:await repo.request(res.locals.userId)})});
 return router;
}
