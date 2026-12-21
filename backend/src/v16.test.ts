import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {AppCache, MemoryCacheStore, type CacheStore} from './core/cache.ts';

test('AppCache coalesces concurrent requests (cache stampede protection)', async () => {
  const cache = new AppCache(new MemoryCacheStore());
  let loads = 0;
  const loader = async () => {
    loads++;
    await new Promise(r => setTimeout(r, 25));
    return {runs: 42, wickets: 1};
  };
  const results = await Promise.all(
    Array.from({length: 50}, () => cache.getOrSet('public:match:m1', 5000, loader))
  );
  assert.equal(loads, 1);
  assert.equal(results.length, 50);
  assert.deepEqual(results[0], {runs: 42, wickets: 1});
  const stats = cache.getStats();
  assert.equal(stats.misses, 1);
  assert.equal(stats.coalesced, 49);

  // Subsequent read hits cache directly without invoking loader again
  await cache.getOrSet('public:match:m1', 5000, loader);
  assert.equal(loads, 1);
  assert.equal(cache.getStats().hits, 1);

  // Event-driven invalidation evicts entry immediately
  await cache.invalidate('public:match:m1');
  await cache.getOrSet('public:match:m1', 5000, loader);
  assert.equal(loads, 2);
});

test('AppCache gracefully falls back to loader when cache backend throws', async () => {
  const brokenStore: CacheStore = {
    get: async () => {
      throw new Error('redis down');
    },
    set: async () => {
      throw new Error('redis down');
    },
    del: async () => {
      throw new Error('redis down');
    }
  };
  const cache = new AppCache(brokenStore);
  const value = await cache.getOrSet('public:tournament:t1', 4000, async () => ({ok: true}));
  assert.deepEqual(value, {ok: true});
  assert.ok(cache.getStats().errors >= 2);
});

test('AppCache invalidatePrefix clears matching entries only', async () => {
  const cache = new AppCache(new MemoryCacheStore());
  let countA = 0;
  let countB = 0;
  await cache.getOrSet('public:tournament:1', 5000, async () => ++countA);
  await cache.getOrSet('public:match:1', 5000, async () => ++countB);
  await cache.invalidatePrefix('public:tournament:');
  assert.equal(await cache.getOrSet('public:tournament:1', 5000, async () => ++countA), 2);
  assert.equal(await cache.getOrSet('public:match:1', 5000, async () => ++countB), 1);
});

test('/metrics includes cache stats', async () => {
  const dummyRepo = {get: async () => null, list: async () => [], create: async () => true, save: async () => true};
  const app = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'development'}
  });
  const res = await request(app).get('/metrics');
  assert.equal(res.status, 200);
  assert.equal(res.body.version, '0.18.0');
  assert.deepEqual(res.body.cache, {hits: 0, misses: 0, coalesced: 0, errors: 0});
});
