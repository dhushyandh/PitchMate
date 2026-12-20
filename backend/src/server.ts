import {buildApp} from './app.ts';
import {loadConfig} from './config.ts';
import {logger} from './logger.ts';

const config = loadConfig(process.env);
const app = buildApp();

const server = app.listen(config.port, () => {
  logger.info('server_started', {
    port: config.port,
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
  server.close(err => {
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
