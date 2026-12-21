import {append, derive, type Match} from '../../shared/scoring-engine/index.ts';
import {analyzeInnings} from '../../shared/scoring-engine/analytics.ts';
import {AppCache, MemoryCacheStore} from './core/cache.ts';

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return Math.round(sorted[idx] * 1000) / 1000;
}

function build20OverMatch(): Match {
  let m: Match = {
    config: {
      id: 'bench-20ov',
      teams: [
        {id: 'a', name: 'Alpha XI', players: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'P11']},
        {id: 'b', name: 'Beta XI', players: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6']}
      ],
      overs: 20,
      playersPerSide: 11,
      battingFirst: 0,
      ground: 'Benchmark Stadium',
      createdAt: '2026-12-21T00:00:00.000Z'
    },
    events: []
  };
  let seq = 0;
  const add = (cmd: Parameters<typeof append>[1]) => {
    m = append(m, cmd, `e-${++seq}`, '2026-12-21T00:00:00.000Z');
  };
  add({type: 'start', striker: 'P1', nonStriker: 'P2', bowler: 'B1'});
  for (let ov = 0; ov < 20; ov++) {
    if (ov > 0) add({type: 'new-bowler', name: `B${(ov % 5) + 1}`});
    for (let ball = 0; ball < 6; ball++) {
      add({type: 'delivery', runs: (ov + ball) % 5 === 0 ? 4 : ball % 2});
    }
  }
  return m;
}

async function run() {
  const match = build20OverMatch();
  const payloadBytes = Buffer.byteLength(JSON.stringify(match), 'utf8');

  // 1. Measure derive() latency on a full 20-over (120-ball) innings
  const deriveSamples: number[] = [];
  for (let i = 0; i < 200; i++) {
    const t0 = performance.now();
    derive(match);
    deriveSamples.push(performance.now() - t0);
  }
  deriveSamples.sort((a, b) => a - b);

  // 2. Measure analyzeInnings() latency
  const state = derive(match);
  const analyzeSamples: number[] = [];
  for (let i = 0; i < 200; i++) {
    const t0 = performance.now();
    analyzeInnings(state.innings[0]);
    analyzeSamples.push(performance.now() - t0);
  }
  analyzeSamples.sort((a, b) => a - b);

  // 3. Measure cache stampede coalescing (100 concurrent spectator reads, simulated 15ms DB query)
  const cache = new AppCache(new MemoryCacheStore());
  let dbLoads = 0;
  const tStart = performance.now();
  await Promise.all(
    Array.from({length: 100}, () =>
      cache.getOrSet('public:tournament:bench', 4000, async () => {
        dbLoads++;
        await new Promise(r => setTimeout(r, 15));
        return state;
      })
    )
  );
  const stampedeMs = Math.round((performance.now() - tStart) * 100) / 100;

  // 4. Measure warm cache read latency
  const warmSamples: number[] = [];
  for (let i = 0; i < 500; i++) {
    const t0 = performance.now();
    await cache.getOrSet('public:tournament:bench', 4000, async () => state);
    warmSamples.push(performance.now() - t0);
  }
  warmSamples.sort((a, b) => a - b);

  console.log(
    JSON.stringify(
      {
        nodeVersion: process.version,
        matchEvents: match.events.length,
        matchJsonBytes: payloadBytes,
        deriveMs: {p50: percentile(deriveSamples, 0.5), p95: percentile(deriveSamples, 0.95), p99: percentile(deriveSamples, 0.99)},
        analyzeInningsMs: {p50: percentile(analyzeSamples, 0.5), p95: percentile(analyzeSamples, 0.95), p99: percentile(analyzeSamples, 0.99)},
        stampede100Concurrent: {dbLoads, totalMs: stampedeMs, stats: cache.getStats()},
        warmCacheReadMs: {p50: percentile(warmSamples, 0.5), p95: percentile(warmSamples, 0.95), p99: percentile(warmSamples, 0.99)},
        rssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10
      },
      null,
      2
    )
  );
}

void run();
