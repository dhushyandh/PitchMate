import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {createCachedAuthenticator} from './core/auth-cache.ts';
import {MemoryCacheStore} from './core/cache.ts';
import {RequestMetrics} from './core/metrics.ts';

function fakeJwt(expOffsetSeconds: number): string {
  const header = Buffer.from(JSON.stringify({alg: 'HS256', typ: 'JWT'})).toString('base64url');
  const payload = Buffer.from(JSON.stringify({exp: Math.floor(Date.now() / 1000) + expOffsetSeconds})).toString('base64url');
  return `${header}.${payload}.sig`;
}

test('MemoryCacheStore handles TTL, eviction, and delete', async () => {
  const cache = new MemoryCacheStore(2);
  await cache.set('a', '1', 5000);
  await cache.set('b', '2', 5000);
  assert.equal(await cache.get('a'), '1'); // refreshes 'a', so 'b' becomes oldest
  await cache.set('c', '3', 5000); // evicts 'b'
  assert.equal(await cache.get('b'), null);
  assert.equal(await cache.get('a'), '1');
  assert.equal(await cache.get('c'), '3');
  await cache.del('a');
  assert.equal(await cache.get('a'), null);
  await cache.set('short', 'x', 15);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(await cache.get('short'), null);
});

test('createCachedAuthenticator caches positive results, skips negative, and rejects expired JWTs', async () => {
  const cache = new MemoryCacheStore();
  let calls = 0;
  const cachedAuth = createCachedAuthenticator(async token => {
    calls++;
    return token === 'bad' ? null : 'user-123';
  }, cache, 10_000);

  const valid = fakeJwt(60);
  assert.equal(await cachedAuth(valid), 'user-123');
  assert.equal(await cachedAuth(valid), 'user-123');
  assert.equal(calls, 1);

  assert.equal(await cachedAuth('bad'), null);
  assert.equal(await cachedAuth('bad'), null);
  assert.equal(calls, 3);

  const expired = fakeJwt(-10);
  assert.equal(await cachedAuth(expired), null);
  assert.equal(calls, 3);
});

test('RequestMetrics tracks counts, error classes, and p95 latency', () => {
  const m = new RequestMetrics();
  m.record(200, 10);
  m.record(200, 20);
  m.record(404, 30);
  m.record(500, 40);
  const snap = m.snapshot();
  assert.equal(snap.requestsTotal, 4);
  assert.equal(snap.errors4xx, 1);
  assert.equal(snap.errors5xx, 1);
  assert.equal(snap.avgLatencyMs, 25);
  assert.ok(snap.p95LatencyMs >= 30);
  assert.ok(snap.memoryRssMb > 0);
});

test('/metrics endpoint is enabled in dev, disabled in prod by default, and supports token gating', async () => {
  const dummyRepo = {get: async () => null, list: async () => [], create: async () => true, save: async () => true};

  const devApp = buildApp({repo: dummyRepo, authenticate: async () => null, pepper: 'p'.repeat(32), env: {NODE_ENV: 'development'}});
  const devRes = await request(devApp).get('/metrics');
  assert.equal(devRes.status, 200);
  assert.equal(devRes.body.version, '0.21.0');
  assert.ok(typeof devRes.body.requestsTotal === 'number');

  const prodApp = buildApp({repo: dummyRepo, authenticate: async () => null, pepper: 'p'.repeat(32), env: {NODE_ENV: 'production'}});
  assert.equal((await request(prodApp).get('/metrics')).status, 404);

  const gatedApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'production', ENABLE_METRICS: 'true', METRICS_TOKEN: 'metrics-secret-token-1234'}
  });
  assert.equal((await request(gatedApp).get('/metrics')).status, 401);
  assert.equal((await request(gatedApp).get('/metrics').set('X-Metrics-Token', 'metrics-secret-token-1234')).status, 200);
});
