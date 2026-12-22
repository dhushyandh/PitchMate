import {randomUUID} from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import {ApiError} from './collaboration.ts';
import {logger} from './logger.ts';
import {uuidSchema} from './schemas.ts';

const VALID_REQUEST_ID = /^[a-zA-Z0-9._-]{1,100}$/;

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('X-Request-Id');
  const id = incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}

export function accessLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('http_request', {
      requestId: res.locals.requestId,
      method: req.method,
      path: req.route?.path ? String(req.route.path) : req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100
    });
  });
  next();
}

export function requireAuth(
  authenticate: (token: string) => Promise<string | null>,
  enforceUuid = true
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1]?.trim();
    if (!token) {
      res.status(401).json({error: 'Sign in required'});
      return;
    }
    const uid = await authenticate(token);
    if (!uid || (enforceUuid && !uuidSchema.safeParse(uid).success)) {
      res.status(401).json({error: 'Invalid session'});
      return;
    }
    res.locals.userId = uid;
    next();
  };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  void _next;
  const status =
    err instanceof ApiError
      ? err.status
      : typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as {status: unknown}).status)
        : 500;
  const safeStatus = Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500;

  if (safeStatus >= 500) {
    logger.error('unhandled_error', {
      requestId: res.locals.requestId,
      method: req.method,
      path: req.route?.path ? String(req.route.path) : req.path,
      status: safeStatus,
      error: err
    });
  }

  const message =
    err instanceof ApiError
      ? err.message
      : safeStatus === 400
        ? 'Malformed JSON'
        : safeStatus === 413
          ? 'Request too large'
          : 'Unexpected server error';

  res.status(safeStatus).json({error: message});
}
