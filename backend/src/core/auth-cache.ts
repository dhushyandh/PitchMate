import {createHash} from 'node:crypto';
import type {CacheStore} from './cache.ts';

function tokenHash(token: string): string {
  return 'auth:' + createHash('sha256').update(token).digest('hex');
}

function jwtRemainingMs(token: string): number | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {exp?: unknown};
    if (typeof payload.exp !== 'number') return null;
    return payload.exp * 1000 - Date.now();
  } catch {
    return null;
  }
}

/**
 * Wraps Supabase Auth token verification with a short-TTL SHA-256-keyed cache.
 * Never caches raw tokens or negative results, and always caps TTL by the JWT exp claim.
 */
export function createCachedAuthenticator(
  authenticate: (token: string) => Promise<string | null>,
  cache: CacheStore,
  defaultTtlMs = 45_000
): (token: string) => Promise<string | null> {
  return async (token: string) => {
    const remaining = jwtRemainingMs(token);
    if (remaining !== null && remaining <= 0) {
      return null;
    }
    const key = tokenHash(token);
    const cached = await cache.get(key).catch(()=>null);
    if (cached) {
      return cached;
    }
    const userId = await authenticate(token);
    if (!userId) {
      return null;
    }
    const ttl = remaining !== null ? Math.min(defaultTtlMs, Math.max(1_000, remaining)) : defaultTtlMs;
    await cache.set(key, userId, Math.min(ttl, remaining ?? ttl)).catch(()=>{});
    return userId;
  };
}
