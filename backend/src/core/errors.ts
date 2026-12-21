import type {ZodType} from 'zod';
import {ApiError} from '../collaboration.ts';

export {ApiError};

export function parse<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError(400, 'Invalid request');
  }
  return result.data;
}
