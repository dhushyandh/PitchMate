import type {ZodType} from 'zod';
import {ApiError} from '../collaboration.ts';
import {logger} from '../logger.ts';

export {ApiError};

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    logger.warn('validation_failed', {
      issues: result.error.issues.slice(0, 8).map(i => ({
        path: i.path.join('.'),
        code: i.code,
        message: i.message
      }))
    });
    throw new ApiError(400, 'Invalid request');
  }
  return result.data;
}
