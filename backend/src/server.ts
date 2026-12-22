import {buildApp} from './app.ts';
import {loadConfig} from './config.ts';
import {connectRedis} from './core/redis.ts';
import {closeSseStreams} from './core/realtime.ts';
import {logger} from './logger.ts';

const config = loadConfig(process.env);
const redisUrl=process.env.REDIS_URL?.trim();
if(redisUrl&&!/^rediss?:\/\//.test(redisUrl))throw new Error('REDIS_URL must be a Redis URL');
const redis=redisUrl?await connectRedis(redisUrl):undefined;
const app = buildApp(undefined,redis);

const server = app.listen(config.port, () => {
  logger.info('server_started', {
    port: config.port,
    redisConfigured:!!redis,
    nodeEnv: config.nodeEnv,
    cloudConfigured: Boolean(config.cloud),
    docsEnabled: config.enableDocs,
    trustProxy: config.trustProxy
  });
});

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('shutdown_initiated', {signal});
  const timer = setTimeout(() => {
    logger.error('shutdown_forced', {signal});
    process.exit(1);
  }, 10_000);
  timer.unref();
  closeSseStreams();
  server.close(err => {
    redis?.close();
    clearTimeout(timer);
    if (err) {
      logger.error('shutdown_error', {signal, error: err});
      process.exit(1);
    }
    logger.info('shutdown_complete', {signal});
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', reason => {
  logger.error('unhandled_rejection', {error: reason});
});
process.on('uncaughtException', err => {
  logger.error('uncaught_exception', {error: err});
  shutdown('uncaughtException');
});
