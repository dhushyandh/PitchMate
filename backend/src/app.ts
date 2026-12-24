import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import {rateLimit,type Store} from 'express-rate-limit';
import {Collaboration, type MatchRepository} from './collaboration.ts';
import {loadConfig} from './config.ts';
import {PersonalBackup, type BackupRepository} from './backup.ts';
import {Cricket, type CricketRepository} from './cricket.ts';
import {LiveTournaments, type LiveRepository} from './live-tournament.ts';
import {createCachedAuthenticator} from './core/auth-cache.ts';
import {AppCache, MemoryCacheStore, type CacheStore} from './core/cache.ts';
import {LocalRealtimeBus, type RealtimeBus} from './core/realtime.ts';
import {RequestMetrics} from './core/metrics.ts';
import {accessLoggerMiddleware, errorHandler, requestIdMiddleware, requireAuth} from './middleware.ts';
import {createDocsRouter} from './openapi.ts';
import {createCloud} from './repository.ts';
import {tournamentWatchRouter} from './tournament-watch.ts';
import {watchRouter} from './watch.ts';
import {createHealthRouter} from './modules/health/routes.ts';
import {createPlayersRouter} from './modules/players/routes.ts';
import {createTeamsRouter} from './modules/teams/routes.ts';
import {createMatchesRouter} from './modules/matches/routes.ts';
import {createScoringRouter} from './modules/scoring/routes.ts';
import {createPublicTournamentsRouter, createTournamentsRouter} from './modules/tournaments/routes.ts';
import {createTournamentV2Router} from './modules/tournaments/v2-routes.ts';
import type {TournamentV2Repository} from './modules/tournaments/v2-repository.ts';
import {createBackupsRouter} from './modules/backups/routes.ts';
import {createSpectatorsRouter} from './modules/spectators/routes.ts';

import {createAccountRouter} from './modules/account/routes.ts';
import type {AccountRepository} from './modules/account/repository.ts';
const API_VERSION = '0.21.0';
type RuntimeOptions={cache?:CacheStore;realtimeBus?:RealtimeBus;limitStore?:Store;inviteLimitStore?:Store;ready?:()=>Promise<void>};

type Options = {
  repo: MatchRepository;
  authenticate: (token: string) => Promise<string | null>;
  pepper: string;
  cricketRepo?: CricketRepository;
  backupRepo?: BackupRepository;
  liveRepo?: LiveRepository;
  tournamentV2Repo?: TournamentV2Repository;
  accountRepo?: AccountRepository;
  readyCheck?: () => Promise<void>;
  cache?: CacheStore;
  realtimeBus?: RealtimeBus;
  env?: NodeJS.ProcessEnv;
};

export function buildApp(options?: Options,runtime:RuntimeOptions={}) {
  const config = loadConfig(options?.env ?? process.env);
  const prod =
    !options && config.cloud
      ? {...createCloud(config.cloud.supabaseUrl, config.cloud.serviceRoleKey), pepper: config.cloud.pepper}
      : undefined;

  const deps = options ?? prod;
  const dbReady=options?.readyCheck ?? prod?.ping;
  const readyCheck=dbReady?async()=>{await dbReady();await runtime.ready?.()}:undefined;
  const cache = options?.cache ?? runtime.cache ?? new MemoryCacheStore();
  const appCache = new AppCache(cache);
  const realtimeBus = options?.realtimeBus ?? runtime.realtimeBus ?? new LocalRealtimeBus();
  const metrics = new RequestMetrics();

  const live = deps?.liveRepo ? new LiveTournaments(deps.liveRepo, deps.pepper, deps.cricketRepo?new Cricket(deps.cricketRepo,deps.pepper):undefined) : null;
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
  app.use((req, res, next) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
      metrics.record(res.statusCode, durationMs);
    });
    next();
  });
  app.use(accessLoggerMiddleware);
  app.use(helmet());

  const standardJson = express.json({limit: '64kb'});
  app.use((req, res, next) =>
    req.path === '/api/v1/backups' ||
    req.path.startsWith('/api/v1/backups/') ||
    (req.path === '/api/v1/live-tournaments' && req.method === 'POST')
      ? next()
      : standardJson(req, res, next)
  );
  app.use(cors({origin: (origin, cb) => cb(null, !origin || config.webOrigins.includes(origin))}));

  app.use('/api/', rateLimit({windowMs: 60000, limit: 240, store:runtime.limitStore, standardHeaders: 'draft-8', legacyHeaders: false}));
  const invitesLimiter = rateLimit({
    windowMs: 60000,
    limit: 15,
    store:runtime.inviteLimitStore,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false
  });

  // Public infrastructure, docs, and web spectator views
  app.use(
    '/',
    createHealthRouter({
      version: API_VERSION,
      cloudConfigured: !!collab,
      readyCheck,
      metrics,
      appCache,
      realtimeBus,
      enableMetrics: config.enableMetrics && (!config.isProduction || !!config.metricsToken),
      metricsToken: config.metricsToken
    })
  );
  app.use(
    '/docs',
    createDocsRouter({enableDocs: config.enableDocs, docsToken: config.docsToken, version: API_VERSION})
  );
  app.get('/account-deletion',(_req,res)=>{
    res.set('Cache-Control','no-store');
    const raw=(options?.env??process.env).ACCOUNT_PORTAL_URL;
    if(raw){const url=new URL(raw);if(url.protocol==='https:'||(!config.isProduction&&url.protocol==='http:')){res.redirect(302,url.href);return}}
    res.status(503).type('html').send('<!doctype html><meta charset="utf-8"><title>Pitchmate account deletion</title><h1>Delete your Pitchmate account</h1><p>Open Pitchmate, choose Settings → Delete account, sign in and confirm your request. The external web request portal has not been configured yet.</p>');
  });
  app.use('/watch', watchRouter());
  app.use('/tournament', tournamentWatchRouter());
  app.use('/api/v1/public/tournaments', createPublicTournamentsRouter(live, appCache, realtimeBus));
  app.use('/api/v1/public/matches', createSpectatorsRouter(collab, invitesLimiter, realtimeBus));

  // Authenticated API boundary
  app.use('/api/v1', (_req, res, next) => {
    if (!deps || !collab) {
      res.status(503).json({error: 'Cloud configuration required'});
      return;
    }
    next();
  });

  if (deps) {
    // Cache verified tokens by SHA-256 hash capped by JWT exp (production only by default; tests stay deterministic).
    const authenticator = !options ? createCachedAuthenticator(deps.authenticate, cache) : deps.authenticate;
    app.use('/api/v1',requireAuth(async token=>{
      const uid=await authenticator(token);
      if(!uid||!deps.accountRepo)return uid;
      const active=await deps.accountRepo.active(uid);
      // Old schema: fall back to fresh authentication, never trust a cached identity.
      return active===null?deps.authenticate(token):active?uid:null;
    },!options));
  }

  // Domain modules
  app.use('/api/v1/account',createAccountRouter(deps?.accountRepo??null));
  app.use('/api/v1/backups', createBackupsRouter(backup));
  app.use('/api/v1/live-tournaments', createTournamentsRouter(live, invitesLimiter, appCache, realtimeBus));
  app.use('/api/v1/tournaments', createTournamentV2Router(deps?.tournamentV2Repo ?? null, live));
  app.use('/api/v1/cricket', createPlayersRouter(cricket));
  app.use('/api/v1/cricket/teams', createTeamsRouter(cricket, invitesLimiter));
  app.use('/api/v1/matches', createMatchesRouter(collab, cricket, invitesLimiter));
  app.use('/api/v1/matches', createScoringRouter(collab, appCache, realtimeBus));

  app.use((_req, res) => res.status(404).json({error: 'Not found'}));
  app.use(errorHandler);
  return app;
}
