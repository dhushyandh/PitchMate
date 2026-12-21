import {z} from 'zod';

export type TrustProxy = boolean | number;

export interface CloudConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  pepper: string;
}

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  port: number;
  webOrigins: string[];
  trustProxy: TrustProxy;
  enableDocs: boolean;
  docsToken: string | null;
  enableMetrics: boolean;
  metricsToken: string | null;
  cloud: CloudConfig | null;
}

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).optional(),
  PORT: z.string().trim().optional(),
  SUPABASE_URL: z.string().trim().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional(),
  MATCH_INVITE_PEPPER: z.string().trim().optional(),
  WEB_ORIGINS: z.string().optional(),
  TRUST_PROXY: z.string().trim().optional(),
  ENABLE_DOCS: z.string().trim().optional(),
  DOCS_TOKEN: z.string().trim().optional(),
  ENABLE_METRICS: z.string().trim().optional(),
  METRICS_TOKEN: z.string().trim().optional()
});

function parsePort(value?: string): number {
  if (!value) return 4000;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return parsed;
}

function parseTrustProxy(value?: string): TrustProxy {
  if (!value || value.toLowerCase() === 'false' || value === '0') return false;
  if (value.toLowerCase() === 'true') return true;
  const hops = Number(value);
  if (Number.isInteger(hops) && hops > 0 && hops <= 10) return hops;
  throw new Error('TRUST_PROXY must be false, true, or an integer hop count between 1 and 10.');
}

function parseOrigins(raw?: string): string[] {
  if (!raw) return [];
  const origins: string[] = [];
  for (const item of raw.split(',').map(s => s.trim()).filter(Boolean)) {
    if (item.includes('*')) {
      throw new Error('WEB_ORIGINS must contain exact origins without wildcards.');
    }
    let parsed: URL;
    try {
      parsed = new URL(item);
    } catch {
      throw new Error(`Invalid origin in WEB_ORIGINS: ${item}`);
    }
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error(`WEB_ORIGINS entries must be exact origins (scheme://host[:port]): ${item}`);
    }
    origins.push(parsed.origin);
  }
  return [...new Set(origins)];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = rawEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error('Invalid environment configuration.');
  }
  const e = parsed.data;
  const nodeEnv = e.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';

  const hasUrl = Boolean(e.SUPABASE_URL);
  const hasKey = Boolean(e.SUPABASE_SERVICE_ROLE_KEY);
  const hasPepper = Boolean(e.MATCH_INVITE_PEPPER);

  let cloud: CloudConfig | null = null;
  if (hasUrl || hasKey || hasPepper) {
    if (!hasUrl || !hasKey || !hasPepper) {
      throw new Error(
        'Cloud configuration is incomplete. Provide SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and MATCH_INVITE_PEPPER together.'
      );
    }
    let supabaseUrl: URL;
    try {
      supabaseUrl = new URL(e.SUPABASE_URL!);
    } catch {
      throw new Error('SUPABASE_URL must be a valid URL.');
    }
    if (supabaseUrl.protocol !== 'https:' && !( !isProduction && supabaseUrl.protocol === 'http:')) {
      throw new Error('SUPABASE_URL must use HTTPS in production.');
    }
    if (e.MATCH_INVITE_PEPPER!.length < 32) {
      throw new Error('MATCH_INVITE_PEPPER must be at least 32 characters long.');
    }
    cloud = {
      supabaseUrl: supabaseUrl.origin,
      serviceRoleKey: e.SUPABASE_SERVICE_ROLE_KEY!,
      pepper: e.MATCH_INVITE_PEPPER!
    };
  }

  const enableDocs =
    e.ENABLE_DOCS !== undefined
      ? e.ENABLE_DOCS.toLowerCase() === 'true'
      : !isProduction;

  const docsToken = e.DOCS_TOKEN && e.DOCS_TOKEN.length > 0 ? e.DOCS_TOKEN : null;
  if (docsToken && docsToken.length < 16) {
    throw new Error('DOCS_TOKEN must be at least 16 characters long when provided.');
  }

  const enableMetrics =
    e.ENABLE_METRICS !== undefined
      ? e.ENABLE_METRICS.toLowerCase() === 'true'
      : !isProduction;

  const metricsToken = e.METRICS_TOKEN && e.METRICS_TOKEN.length > 0 ? e.METRICS_TOKEN : null;
  if (metricsToken && metricsToken.length < 16) {
    throw new Error('METRICS_TOKEN must be at least 16 characters long when provided.');
  }

  return {
    nodeEnv,
    isProduction,
    port: parsePort(e.PORT),
    webOrigins: parseOrigins(e.WEB_ORIGINS),
    trustProxy: parseTrustProxy(e.TRUST_PROXY),
    enableDocs,
    docsToken,
    enableMetrics,
    metricsToken,
    cloud
  };
}
