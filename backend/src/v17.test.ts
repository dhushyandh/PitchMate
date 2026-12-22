import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {formatSseEvent, LocalRealtimeBus} from './core/realtime.ts';

test('LocalRealtimeBus fans out to subscribers and cleans up without leaks', () => {
  const bus = new LocalRealtimeBus({maxPerTopic: 100, maxGlobal: 200});
  const received: number[] = [];
  const unsubs = Array.from({length: 50}, (_, idx) =>
    bus.subscribe('match:m1', evt => {
      assert.equal(evt.event, 'update');
      received.push(idx);
    })
  );
  assert.ok(unsubs.every(Boolean));
  assert.equal(bus.stats().activeSubscribers, 50);
  assert.equal(bus.stats().activeTopics, 1);

  const delivered = bus.publish('match:m1', 'update', {version: 3});
  assert.equal(delivered, 50);
  assert.equal(received.length, 50);

  // Double-unsubscribe is idempotent and leaves zero leaked listeners/topics
  for (const unsub of unsubs) {
    unsub!();
    unsub!();
  }
  assert.equal(bus.stats().activeSubscribers, 0);
  assert.equal(bus.stats().activeTopics, 0);
  assert.equal(bus.publish('match:m1', 'update', {version: 4}), 0);
});

test('LocalRealtimeBus enforces per-topic and global connection caps', () => {
  const bus = new LocalRealtimeBus({maxPerTopic: 2, maxGlobal: 3});
  const u1 = bus.subscribe('match:a', () => {});
  const u2 = bus.subscribe('match:a', () => {});
  const u3 = bus.subscribe('match:a', () => {}); // exceeds per-topic
  assert.ok(u1 && u2);
  assert.equal(u3, null);

  const u4 = bus.subscribe('match:b', () => {}); // allowed (global = 3)
  const u5 = bus.subscribe('match:c', () => {}); // exceeds global
  assert.ok(u4);
  assert.equal(u5, null);
  assert.equal(bus.stats().rejectedTotal, 2);

  bus.closeAll();
  assert.equal(bus.stats().activeSubscribers, 0);
  assert.equal(bus.stats().activeTopics, 0);
});

test('LocalRealtimeBus isolates throwing subscribers', () => {
  const bus = new LocalRealtimeBus();
  let ok = false;
  bus.subscribe('match:x', () => {
    throw new Error('broken socket');
  });
  bus.subscribe('match:x', () => {
    ok = true;
  });
  assert.equal(bus.publish('match:x', 'update', {version: 1}), 1);
  assert.equal(ok, true);
});

test('formatSseEvent outputs valid SSE wire format', () => {
  const raw = formatSseEvent({topic: 'match:1', event: 'update', id: 7, data: {version: 2}});
  assert.equal(raw, 'id: 7\nevent: update\ndata: {"version":2}\n\n');
});

test('spectator SSE stream rejects missing credential and /metrics reports realtime stats', async () => {
  const dummyRepo = {get: async () => null, list: async () => [], create: async () => true, save: async () => true};
  const app = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'development'}
  });
  const missing = await request(app).get('/api/v1/public/matches/m1/stream');
  assert.equal(missing.status, 400);

  const metrics = await request(app).get('/metrics');
  assert.equal(metrics.status, 200);
  assert.equal(metrics.body.version, '0.21.0');
  assert.deepEqual(metrics.body.realtime, {
    activeTopics: 0,
    activeSubscribers: 0,
    publishedTotal: 0,
    deliveredTotal: 0,
    rejectedTotal: 0
  });
});
