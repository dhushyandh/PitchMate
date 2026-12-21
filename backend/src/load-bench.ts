import {LocalRealtimeBus} from './core/realtime.ts';

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return Math.round(sorted[idx] * 1000) / 1000;
}

function runTier(totalSubscribers: number, matchCount: number, eventsPerMatch: number) {
  const bus = new LocalRealtimeBus({maxPerTopic: 1000, maxGlobal: 5000});
  const perMatch = Math.floor(totalSubscribers / matchCount);
  const unsubs: (() => void)[] = [];
  const latencies: number[] = [];
  let deliveredCount = 0;

  for (let m = 0; m < matchCount; m++) {
    const topic = `match:ground-${m}`;
    for (let s = 0; s < perMatch; s++) {
      const u = bus.subscribe(topic, evt => {
        const sentAt = evt.data.sentAt as number;
        latencies.push(performance.now() - sentAt);
        deliveredCount++;
      });
      if (u) unsubs.push(u);
    }
  }

  const t0 = performance.now();
  for (let e = 0; e < eventsPerMatch; e++) {
    for (let m = 0; m < matchCount; m++) {
      bus.publish(`match:ground-${m}`, 'update', {version: e + 1, sentAt: performance.now()});
    }
  }
  const elapsedMs = performance.now() - t0;
  for (const u of unsubs) u();
  latencies.sort((a, b) => a - b);

  return {
    subscribers: unsubs.length,
    matches: matchCount,
    eventsPublished: matchCount * eventsPerMatch,
    deliveries: deliveredCount,
    elapsedMs: Math.round(elapsedMs * 100) / 100,
    deliveriesPerSec: Math.round((deliveredCount / Math.max(elapsedMs, 0.001)) * 1000),
    latencyMs: {
      p50: percentile(latencies, 0.5),
      p95: percentile(latencies, 0.95),
      p99: percentile(latencies, 0.99)
    },
    leakedSubscribers: bus.stats().activeSubscribers,
    rssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10
  };
}

const results = [
  runTier(50, 5, 20),
  runTier(200, 5, 20),
  runTier(500, 5, 20)
];

console.log(JSON.stringify({nodeVersion: process.version, tiers: results}, null, 2));
