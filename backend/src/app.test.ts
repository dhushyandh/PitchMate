import {test} from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {buildApp} from './app.ts';
import {loadConfig} from './config.ts';
import {redact} from './logger.ts';

const dummyRepo = {
  get: async () => null,
  list: async () => [],
  create: async () => true,
  save: async () => true
};

test('health endpoint returns ok, version, and request id', async () => {
  const r = await request(buildApp()).get('/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.status, 'ok');
  assert.equal(r.body.version, '0.18.1');
  assert.equal(r.headers['x-powered-by'], undefined);
  assert.ok(r.headers['x-request-id']);
});

test('valid incoming X-Request-Id is echoed back', async () => {
  const r = await request(buildApp()).get('/health').set('X-Request-Id', 'req-abc-123');
  assert.equal(r.status, 200);
  assert.equal(r.headers['x-request-id'], 'req-abc-123');
});

test('cloud write cannot succeed without configuration or authorization', async () => {
  const r = await request(buildApp()).post('/api/v1/matches').send({});
  assert.ok([401, 503].includes(r.status));
});

test('unknown route returns JSON 404', async () => {
  const r = await request(buildApp()).get('/missing');
  assert.equal(r.status, 404);
  assert.deepEqual(r.body, {error: 'Not found'});
});

test('ready endpoint reports 503 when unconfigured, 200 when healthy, 503 when DB fails', async () => {
  const unconfigured = await request(buildApp()).get('/ready');
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.body.database, 'unconfigured');

  const okApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    readyCheck: async () => {}
  });
  const ready = await request(okApp).get('/ready');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, 'ready');
  assert.equal(ready.body.database, 'ok');

  const failingApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    readyCheck: async () => {
      throw new Error('connection refused');
    }
  });
  const failed = await request(failingApp).get('/ready');
  assert.equal(failed.status, 503);
  assert.equal(failed.body.database, 'unavailable');
});

test('OpenAPI spec and Swagger UI are served outside production and gated in production', async () => {
  const devApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'development'}
  });
  const spec = await request(devApp).get('/docs/openapi.json');
  assert.equal(spec.status, 200);
  assert.equal(spec.body.openapi, '3.1.0');
  assert.ok(spec.body.paths['/ready']);
  assert.ok(spec.body.paths['/api/v1/matches']);
  assert.ok(spec.body.paths['/api/v1/matches/{id}/undo']);

  const ui = await request(devApp).get('/docs/');
  assert.equal(ui.status, 200);
  assert.match(ui.text, /SwaggerUIBundle/);

  const prodApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'production'}
  });
  assert.equal((await request(prodApp).get('/docs/openapi.json')).status, 404);

  const tokenApp = buildApp({
    repo: dummyRepo,
    authenticate: async () => null,
    pepper: 'p'.repeat(32),
    env: {NODE_ENV: 'production', ENABLE_DOCS: 'true', DOCS_TOKEN: 'docs-secret-token-1234'}
  });
  assert.equal((await request(tokenApp).get('/docs/openapi.json')).status, 401);
  assert.equal(
    (await request(tokenApp).get('/docs/openapi.json').set('X-Docs-Token', 'docs-secret-token-1234')).status,
    200
  );
});

test('loadConfig rejects invalid production and security settings', () => {
  assert.throws(() => loadConfig({SUPABASE_URL: 'https://example.supabase.co'}), /incomplete/i);
  assert.throws(
    () =>
      loadConfig({
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'key',
        MATCH_INVITE_PEPPER: 'short'
      }),
    /32 characters/i
  );
  assert.throws(() => loadConfig({WEB_ORIGINS: 'https://*.example.com'}), /wildcard/i);
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: 'production',
        SUPABASE_URL: 'http://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'key',
        MATCH_INVITE_PEPPER: 'p'.repeat(32)
      }),
    /HTTPS/i
  );
  assert.throws(() => loadConfig({TRUST_PROXY: '99'}), /TRUST_PROXY/i);
  assert.throws(() => loadConfig({DOCS_TOKEN: 'too-short'}), /DOCS_TOKEN/i);

  const valid = loadConfig({
    NODE_ENV: 'production',
    PORT: '8080',
    TRUST_PROXY: '1',
    WEB_ORIGINS: 'https://app.pitchmate.example,http://localhost:8081',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'srv-key',
    MATCH_INVITE_PEPPER: 'p'.repeat(32)
  });
  assert.equal(valid.port, 8080);
  assert.equal(valid.trustProxy, 1);
  assert.equal(valid.enableDocs, false);
  assert.deepEqual(valid.webOrigins, ['https://app.pitchmate.example', 'http://localhost:8081']);
});

test('logger redact hides sensitive keys recursively', () => {
  const cleaned = redact({
    method: 'POST',
    headers: {authorization: 'Bearer secret', 'x-request-id': 'r1'},
    nested: {pin: '12345678', token: 'abc', serviceRoleKey: 'xyz', ok: 'visible'}
  }) as Record<string, Record<string, string>>;
  assert.equal(cleaned.method, 'POST');
  assert.equal(cleaned.headers.authorization, '[REDACTED]');
  assert.equal(cleaned.headers['x-request-id'], 'r1');
  assert.equal(cleaned.nested.pin, '[REDACTED]');
  assert.equal(cleaned.nested.token, '[REDACTED]');
  assert.equal(cleaned.nested.serviceRoleKey, '[REDACTED]');
  assert.equal(cleaned.nested.ok, 'visible');
});
