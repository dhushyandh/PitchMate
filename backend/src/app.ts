import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import {rateLimit} from 'express-rate-limit';
import {z} from 'zod';
import {ApiError, Collaboration, type MatchRepository} from './collaboration.ts';
import {loadConfig} from './config.ts';
import {Cricket, type CricketRepository} from './cricket.ts';
import {logger} from './logger.ts';
import {accessLoggerMiddleware, errorHandler, requestIdMiddleware, requireAuth} from './middleware.ts';
import {createDocsRouter} from './openapi.ts';
import {createCloud} from './repository.ts';
import {
  changeSchema,
  clubIdSchema,
  confirmResultSchema,
  createInviteSchema,
  createMatchSchema,
  createTeamSchema,
  credentialSchema,
  idSchema,
  joinMatchSchema,
  listMatchesQuerySchema,
  profileSchema,
  submissionSchema,
  teamCodeSchema,
  undoSchema,
  uuidSchema
} from './schemas.ts';
import {LiveTournaments,fixtureKeySchema,publishSchema,liveEventSchema,liveUndoSchema,liveStartSchema,liveJoinSchema,liveVisibilitySchema,liveEditSchema,type LiveRepository} from './live-tournament.ts';
import {tournamentWatchRouter} from './tournament-watch.ts';
import {watchRouter} from './watch.ts';
import {PersonalBackup,backupKeySchema,backupListSchema,backupPutSchema,type BackupRepository} from './backup.ts';
import {clubPrefix} from '../../shared/cricket/types.ts';

const API_VERSION = '0.14.0';

type Options = {
  repo: MatchRepository;
  authenticate: (token: string) => Promise<string | null>;
  pepper: string;
  cricketRepo?: CricketRepository;
  backupRepo?: BackupRepository;
  liveRepo?: LiveRepository;
  readyCheck?: () => Promise<void>;
  env?: NodeJS.ProcessEnv;
};

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const p = schema.safeParse(value);
  if (!p.success) throw new ApiError(400, 'Invalid request');
  return p.data;
}

export function buildApp(options?: Options) {
  const config = loadConfig(options?.env ?? process.env);
  const prod =
    !options && config.cloud
      ? {...createCloud(config.cloud.supabaseUrl, config.cloud.serviceRoleKey), pepper: config.cloud.pepper}
      : undefined;

  const deps = options ?? prod;
  const readyCheck = options?.readyCheck ?? prod?.ping;
  const live=deps?.liveRepo?new LiveTournaments(deps.liveRepo,deps.pepper):null;
  const lt=()=>{if(!live)throw new ApiError(503,'Live tournaments are not configured');return live};
  const backup = deps?.backupRepo ? new PersonalBackup(deps.backupRepo) : null;
  const cricket = deps?.cricketRepo ? new Cricket(deps.cricketRepo, deps.pepper) : null;
  const collab = deps
    ? new Collaboration(
        deps.repo,
        deps.pepper,
        cricket ? (user, cfg, s) => cricket.requireRepresentative(user, cfg, s) : undefined
      )
    : null;

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy !== false) {
    app.set('trust proxy', config.trustProxy);
  }
  app.use(requestIdMiddleware);
  app.use(accessLoggerMiddleware);
  app.use(helmet());
  const standardJson=express.json({limit:'64kb'});
  app.use((req,res,next)=>req.path==='/api/v1/backups'||(req.path.startsWith('/api/v1/backups/')||req.path==='/api/v1/live-tournaments'&&req.method==='POST')?next():standardJson(req,res,next));
  app.use(cors({origin: (origin, cb) => cb(null, !origin || config.webOrigins.includes(origin))}));

  app.use('/api/', rateLimit({windowMs: 60000, limit: 240, standardHeaders: 'draft-8', legacyHeaders: false}));
  const invitesLimiter = rateLimit({
    windowMs: 60000,
    limit: 15,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  });

  app.get('/health', (_req, res) =>
    res.json({status: 'ok', cloudConfigured: !!collab, version: API_VERSION})
  );

  app.get('/ready', async (_req, res) => {
    if (!collab || !readyCheck) {
      res.status(503).json({status: 'not_ready', database: 'unconfigured', version: API_VERSION});
      return;
    }
    try {
      await readyCheck();
      res.set('Cache-Control', 'no-store').json({status: 'ready', database: 'ok', version: API_VERSION});
    } catch (err) {
      logger.error('readiness_check_failed', {requestId: res.locals.requestId, error: err});
      res.status(503).json({status: 'not_ready', database: 'unavailable', version: API_VERSION});
    }
  });

  app.use(
    '/docs',
    createDocsRouter({enableDocs: config.enableDocs, docsToken: config.docsToken, version: API_VERSION})
  );

  app.use('/watch',watchRouter());
  app.use('/tournament',tournamentWatchRouter());
  app.get('/api/v1/public/tournaments/:id',async(req,res)=>res.set('Cache-Control','no-store').json(await lt().public(parse(uuidSchema,req.params.id))));

  app.get('/api/v1/public/matches/:id', invitesLimiter, async (req, res) => {
    if (!collab) throw new ApiError(503, 'Cloud configuration required');
    const c = credentialSchema.safeParse(req.header('X-Viewer-Credential'));
    if (!c.success) throw new ApiError(400, 'Viewer credential required');
    res.set('Cache-Control', 'no-store').json(await collab.viewer(parse(idSchema, req.params.id), c.data));
  });

  app.use('/api/v1', (req, res, next) => {
    if (!deps || !collab) {
      res.status(503).json({error: 'Cloud configuration required'});
      return;
    }
    next();
  });

  if (deps) {
    // Enforce UUID format for real Supabase Auth users; allow custom IDs only when tests inject a fake authenticator.
    app.use('/api/v1', requireAuth(deps.authenticate, !options));
  }

  const cr = () => {
    if (!cricket) throw new ApiError(503, 'Registered teams are not configured');
    return cricket;
  };

  app.use('/api/v1/backups',express.json({limit:'2mb'}));
  const personal = () => {if(!backup)throw new ApiError(503,'Personal backup is not configured');return backup};
  app.get('/api/v1/backups', async (req,res) =>
    res.set('Cache-Control','no-store').json(await personal().list(res.locals.userId,parse(backupListSchema,req.query).after)));
  app.get('/api/v1/backups/:key', async (req,res) =>
    res.set('Cache-Control','no-store').json(await personal().read(res.locals.userId,parse(backupKeySchema,req.params.key))));
  app.put('/api/v1/backups/:key', async (req,res) => {
    const p=parse(backupPutSchema,req.body);
    res.set('Cache-Control','no-store').json(await personal().put(res.locals.userId,parse(backupKeySchema,req.params.key),p.record,p.expectedVersion));
  });

  app.get('/api/v1/live-tournaments',async(req,res)=>res.set('Cache-Control','no-store').json(await lt().list(res.locals.userId,parse(z.coerce.number().int().min(0).max(100000).default(0),req.query.offset))));
  app.post('/api/v1/live-tournaments',express.json({limit:'2mb'}),async(req,res)=>{const p=parse(publishSchema,req.body);res.set('Cache-Control','no-store').status(201).json(await lt().publish(res.locals.userId,p.tournament,p.matches))});
  app.get('/api/v1/live-tournaments/:id',async(req,res)=>res.set('Cache-Control','no-store').json(await lt().read(parse(uuidSchema,req.params.id),res.locals.userId)));
  app.post('/api/v1/live-tournaments/:id/visibility',async(req,res)=>{const p=parse(liveVisibilitySchema,req.body);res.json(await lt().visibility(parse(uuidSchema,req.params.id),res.locals.userId,p.revision,p.published))});
  const path='/api/v1/live-tournaments/:id/fixtures/:fixture';
  app.post(path+'/invite',invitesLimiter,async(req,res)=>res.set('Cache-Control','no-store').json(await lt().invite(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId)));
  app.post(path+'/join',invitesLimiter,async(req,res)=>res.json(await lt().join(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId,parse(liveJoinSchema,req.body).code)));
  app.post(path+'/revoke',async(req,res)=>res.json(await lt().revoke(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId)));
  app.post(path+'/configure',async(req,res)=>res.json(await lt().configure(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId,parse(liveEditSchema,req.body))));
  app.post(path+'/start',async(req,res)=>{const p=parse(liveStartSchema,req.body);res.json(await lt().start(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId,p.version,p.battingFirst))});
  app.get(path+'/match',async(req,res)=>res.set('Cache-Control','no-store').json(await lt().match(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId)));
  app.post(path+'/events',async(req,res)=>res.json(await lt().event(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId,parse(liveEventSchema,req.body))));
  app.post(path+'/undo',async(req,res)=>res.json(await lt().undo(parse(uuidSchema,req.params.id),parse(fixtureKeySchema,req.params.fixture),res.locals.userId,parse(liveUndoSchema,req.body))));

  app.get('/api/v1/cricket/profile', async (_req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().profile(res.locals.userId))
  );
  app.put('/api/v1/cricket/profile', async (req, res) =>
    res.json(await cr().save(res.locals.userId, parse(profileSchema, req.body)))
  );
  app.get('/api/v1/cricket/teams', async (_req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().list(res.locals.userId))
  );
  app.post('/api/v1/cricket/teams', async (req, res) =>
    res.status(201).json(await cr().create(res.locals.userId, parse(createTeamSchema, req.body).name))
  );
  app.post('/api/v1/cricket/teams/lookup', invitesLimiter, async (req, res) =>
    res.json(await cr().lookup(res.locals.userId, parse(teamCodeSchema, req.body).code))
  );
  app.post('/api/v1/cricket/teams/join', invitesLimiter, async (req, res) =>
    res.json(await cr().join(res.locals.userId, parse(teamCodeSchema, req.body).code))
  );
  app.get('/api/v1/cricket/teams/:id', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().team(res.locals.userId, parse(clubIdSchema, req.params.id)))
  );
  app.post('/api/v1/cricket/teams/:id/code', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await cr().rotate(res.locals.userId, parse(clubIdSchema, req.params.id)))
  );

  app.post('/api/v1/cricket/teams/:id/rename', async (req,res) =>
    res.set('Cache-Control','no-store').json(await cr().rename(res.locals.userId,parse(clubIdSchema,req.params.id),parse(createTeamSchema,req.body).name)));
  app.post('/api/v1/cricket/teams/:id/remove-member', async (req,res) =>
    res.set('Cache-Control','no-store').json(await cr().remove(res.locals.userId,parse(clubIdSchema,req.params.id),parse(z.object({memberId:idSchema}).strict(),req.body).memberId)));
  app.post('/api/v1/cricket/teams/:id/leave', async (req,res) =>
    res.set('Cache-Control','no-store').json(await cr().leave(res.locals.userId,parse(clubIdSchema,req.params.id))));

  app.post('/api/v1/matches', async (req, res) => {
    const p = parse(createMatchSchema, req.body);
    const registered = p.config.teams.some(t => t.id.startsWith(clubPrefix));
    const prepared = registered
      ? await cr().prepareMatch(res.locals.userId, p.config, p.representativeSide)
      : {config: p.config, links: []};
    res.status(201).json(await collab!.create(res.locals.userId, prepared.config, p.representativeSide, prepared.links));
  });
  app.get('/api/v1/matches', async (req, res) => {
    const p = parse(listMatchesQuerySchema, req.query);
    res.set('Cache-Control', 'no-store').json(await collab!.list(res.locals.userId, p.filter, p.offset, 20));
  });
  app.get('/api/v1/matches/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await collab!.read(parse(idSchema, req.params.id), res.locals.userId));
  });
  app.post('/api/v1/matches/:id/invitations', invitesLimiter, async (req, res) => {
    const p = parse(createInviteSchema, req.body);
    res
      .set('Cache-Control', 'no-store')
      .status(201)
      .json(await collab!.invite(parse(idSchema, req.params.id), res.locals.userId, p.kind, p.expectedVersion));
  });
  app.post('/api/v1/matches/:id/join', invitesLimiter, async (req, res) => {
    const p = parse(joinMatchSchema, req.body);
    res.json(await collab!.join(parse(idSchema, req.params.id), res.locals.userId, p.credential));
  });
  app.post('/api/v1/matches/:id/events', async (req, res) => {
    const p = parse(submissionSchema, req.body);
    res.json(await collab!.event(parse(idSchema, req.params.id), res.locals.userId, p));
  });
  app.post('/api/v1/matches/:id/undo', async (req, res) => {
    const p = parse(undoSchema, req.body);
    res.json(await collab!.undoLast(parse(idSchema, req.params.id), res.locals.userId, p));
  });
  app.post('/api/v1/matches/:id/confirm-innings', async (req, res) => {
    const p = parse(changeSchema, req.body);
    res.json(
      await collab!.confirmInnings(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion, p.scoringEpoch)
    );
  });
  app.post('/api/v1/matches/:id/fallback-scorer', async (req, res) => {
    const p = parse(changeSchema, req.body);
    res.json(
      await collab!.fallback(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion, p.scoringEpoch)
    );
  });
  app.post('/api/v1/matches/:id/confirm-result', async (req, res) => {
    const p = parse(confirmResultSchema, req.body);
    res.json(await collab!.confirmResult(parse(idSchema, req.params.id), res.locals.userId, p.expectedVersion));
  });

  app.use((_req, res) => res.status(404).json({error: 'Not found'}));
  app.use(errorHandler);
  return app;
}
