import {timingSafeEqual} from 'node:crypto';
import express, {type Router} from 'express';
import {logger} from '../../logger.ts';
import type {AppCache} from '../../core/cache.ts';
import type {RealtimeBus} from '../../core/realtime.ts';
import type {RequestMetrics} from '../../core/metrics.ts';

function tokensEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createHealthRouter(options: {
  version: string;
  cloudConfigured: boolean;
  readyCheck?: () => Promise<void>;
  metrics: RequestMetrics;
  appCache?: AppCache;
  realtimeBus?: RealtimeBus;
  enableMetrics: boolean;
  metricsToken: string | null;
}): Router {
  const router = express.Router();

  router.get('/health', (_req, res) =>
    res.json({status: 'ok', cloudConfigured: options.cloudConfigured, version: options.version})
  );

  router.get('/ready', async (_req, res) => {
    if (!options.cloudConfigured || !options.readyCheck) {
      res.status(503).json({status: 'not_ready', database: 'unconfigured', version: options.version});
      return;
    }
    try {
      await options.readyCheck();
      res.set('Cache-Control', 'no-store').json({status: 'ready', database: 'ok', version: options.version});
    } catch (err) {
      logger.error('readiness_check_failed', {requestId: res.locals.requestId, error: err});
      res.status(503).json({status: 'not_ready', database: 'unavailable', version: options.version});
    }
  });

  if (options.enableMetrics) {
    router.get('/metrics', (req, res) => {
      if (options.metricsToken) {
        const candidate =
          req.header('X-Metrics-Token') ??
          req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1]?.trim() ??
          '';
        if (!candidate || !tokensEqual(candidate, options.metricsToken)) {
          res.status(401).json({error: 'Metrics access token required'});
          return;
        }
      }
      res.set('Cache-Control', 'no-store').json({
        version: options.version,
        ...options.metrics.snapshot(),
        ...(options.appCache ? {cache: options.appCache.getStats()} : {}),
        ...(options.realtimeBus ? {realtime: options.realtimeBus.stats()} : {})
      });
    });
  }

  return router;
}
