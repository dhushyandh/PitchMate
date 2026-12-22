export interface MetricsSnapshot {
  uptimeSeconds: number;
  requestsTotal: number;
  errors4xx: number;
  errors5xx: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  heapUsedMb: number;
  memoryRssMb: number;
}

const MAX_SAMPLES = 512;

export class RequestMetrics {
  private readonly startedAt = Date.now();
  private total = 0;
  private errors4xx = 0;
  private errors5xx = 0;
  private sumMs = 0;
  private readonly samples: number[] = [];
  private cursor = 0;

  record(status: number, durationMs: number): void {
    this.total++;
    this.sumMs += durationMs;
    if (status >= 500) this.errors5xx++;
    else if (status >= 400) this.errors4xx++;

    if (this.samples.length < MAX_SAMPLES) {
      this.samples.push(durationMs);
    } else {
      this.samples[this.cursor] = durationMs;
      this.cursor = (this.cursor + 1) % MAX_SAMPLES;
    }
  }

  snapshot(): MetricsSnapshot {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const p95Index = sorted.length ? Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95)) : 0;
    const p95 = sorted.length ? sorted[p95Index] : 0;
    const avg = this.total ? this.sumMs / this.total : 0;
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      requestsTotal: this.total,
      errors4xx: this.errors4xx,
      errors5xx: this.errors5xx,
      avgLatencyMs: Math.round(avg * 100) / 100,
      p50LatencyMs:Math.round((sorted[Math.max(0,Math.ceil(sorted.length*.5)-1)]??0)*100)/100,
      p99LatencyMs:Math.round((sorted[Math.max(0,Math.ceil(sorted.length*.99)-1)]??0)*100)/100,
      heapUsedMb:Math.round(process.memoryUsage().heapUsed/1048576*10)/10,
      p95LatencyMs: Math.round(p95 * 100) / 100,
      memoryRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10
    };
  }
}
