import type {Request, Response} from 'express';

export interface RealtimeEvent {
  topic: string;
  event: string;
  id: number;
  data: Record<string, unknown>;
}

export interface RealtimeStats {
  activeTopics: number;
  activeSubscribers: number;
  publishedTotal: number;
  deliveredTotal: number;
  rejectedTotal: number;
}

export type RealtimeListener = (evt: RealtimeEvent) => void;

export interface RealtimeBus {
  subscribe(topic: string, listener: RealtimeListener): (() => void) | null;
  publish(topic: string, event: string, data: Record<string, unknown>): number;
  stats(): RealtimeStats;
  closeAll(): void;
}

/**
 * In-process Realtime fan-out hub with per-topic and global subscriber caps.
 * Swap with a Redis Pub/Sub adapter implementing RealtimeBus when running multiple backend instances.
 */
export class LocalRealtimeBus implements RealtimeBus {
  private readonly topics = new Map<string, Set<RealtimeListener>>();
  private readonly maxPerTopic: number;
  private readonly maxGlobal: number;
  private seq = 0;
  private activeSubscribers = 0;
  private publishedTotal = 0;
  private deliveredTotal = 0;
  private rejectedTotal = 0;

  constructor(options: {maxPerTopic?: number; maxGlobal?: number} = {}) {
    this.maxPerTopic = options.maxPerTopic ?? 500;
    this.maxGlobal = options.maxGlobal ?? 2000;
  }

  subscribe(topic: string, listener: RealtimeListener): (() => void) | null {
    if (this.activeSubscribers >= this.maxGlobal) {
      this.rejectedTotal++;
      return null;
    }
    let set = this.topics.get(topic);
    if (!set) {
      set = new Set();
      this.topics.set(topic, set);
    }
    if (set.size >= this.maxPerTopic) {
      this.rejectedTotal++;
      return null;
    }
    set.add(listener);
    this.activeSubscribers++;

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      const current = this.topics.get(topic);
      if (current && current.delete(listener)) {
        this.activeSubscribers--;
        if (current.size === 0) {
          this.topics.delete(topic);
        }
      }
    };
  }

  publish(topic: string, event: string, data: Record<string, unknown>): number {
    this.publishedTotal++;
    const set = this.topics.get(topic);
    if (!set || set.size === 0) return 0;

    const evt: RealtimeEvent = {
      topic,
      event,
      id: ++this.seq,
      data
    };
    let delivered = 0;
    for (const listener of set) {
      try {
        listener(evt);
        delivered++;
      } catch {
        // Isolate failing subscriber so other spectators stay live.
      }
    }
    this.deliveredTotal += delivered;
    return delivered;
  }

  stats(): RealtimeStats {
    return {
      activeTopics: this.topics.size,
      activeSubscribers: this.activeSubscribers,
      publishedTotal: this.publishedTotal,
      deliveredTotal: this.deliveredTotal,
      rejectedTotal: this.rejectedTotal
    };
  }

  closeAll(): void {
    this.topics.clear();
    this.activeSubscribers = 0;
  }
}

export function formatSseEvent(evt: RealtimeEvent): string {
  return `id: ${evt.id}\nevent: ${evt.event}\ndata: ${JSON.stringify(evt.data)}\n\n`;
}

const streams=new Set<Response>();
export function closeSseStreams(){for(const res of streams)res.end();streams.clear()}
export function openSseStream(
  req: Request,
  res: Response,
  bus: RealtimeBus,
  topic: string,
  initialData: Record<string, unknown>,
  heartbeatMs = 25_000
): boolean {
  const unsubscribe = bus.subscribe(topic, evt => {
    if (!res.writableEnded && !res.destroyed) {
      if(!res.write(formatSseEvent(evt)))res.end();
      if(evt.data.kind==='visibility')res.end();
    }
  });
  if (!unsubscribe) {
    res.status(503).json({error: 'Too many live viewers right now. Please retry shortly.'});
    return false;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`retry: 3000\nevent: ready\ndata: ${JSON.stringify(initialData)}\n\n`);

  streams.add(res);
  const lifetime=setTimeout(()=>res.end(),120_000);lifetime.unref();
  const heartbeat = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      if(!res.write(': keepalive\n\n'))res.end();
    }
  }, heartbeatMs);
  heartbeat.unref();

  const cleanup = () => {
    clearInterval(heartbeat);
    clearTimeout(lifetime);
    streams.delete(res);
    unsubscribe();
  };

  res.on('close', cleanup);
  res.on('finish',cleanup);
  req.on('aborted', cleanup);
  res.on('error', cleanup);
  return true;
}
