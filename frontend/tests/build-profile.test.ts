import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const load = createRequire(import.meta.url);
const configure = load('../app.config.js');
const config = load('../app.json').expo;
const profiles = load('../eas.json').build;

test('a stale recovery flag cannot disable Google or updates in normal APKs', () => {
  const original = process.env;
  try {
    for (const profile of ['preview', 'production', 'development', 'recovery', '']) {
      process.env = {...original, EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_RECOVERY: '1'};
      const build = configure({config});
      assert.equal(build.extra.recovery, profile === 'recovery');
      assert.equal(build.updates.enabled === false, profile === 'recovery');
      assert.equal(build.extra.eas.projectId, config.extra.eas.projectId);
      assert.equal(build.android.package, config.android.package);
      if (profile && profile !== 'recovery') {
        assert.equal(build.name, config.name);
        for (const key of ['API_URL','SUPABASE_URL','SUPABASE_ANON_KEY','GOOGLE_WEB_CLIENT_ID'])
          assert.ok(profiles[profile].env['EXPO_PUBLIC_'+key]?.trim(), profile+' missing '+key);
      }
    }
  } finally {
    process.env = original;
  }
});

test('exports without injected env keep the four mobile values and never combine projects', () => {
  const original = process.env;
  try {
    process.env = {EXPO_PUBLIC_RECOVERY:'1'};
    const settings = configure({config}).extra.cloud;
    assert.deepEqual(Object.keys(settings).sort(), ['api','google','key','url']);
    assert.equal(settings.key, profiles.preview.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
    assert.equal(settings.google, profiles.preview.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
    process.env.EXPO_PUBLIC_API_URL='https://other.example';
    assert.throws(()=>configure({config}),/Incomplete/);
    process.env.EAS_BUILD_PROFILE='recovery';
    assert.equal(configure({config}).extra.cloud,null);
  } finally { process.env = original; }
});

test('preview enables Sentry native source maps without embedding a token',()=>{
 const original=process.env;
 try{
  process.env={...profiles.preview.env,EAS_BUILD_PROFILE:'preview',SENTRY_AUTH_TOKEN:'fake-secret-for-test'};
  const preview=configure({config});
  assert.deepEqual(preview.plugins.at(-1),['@sentry/react-native/expo',{organization:'dhushyandh',project:'react-native'}]);
  assert.ok(!JSON.stringify(preview).includes('fake-secret-for-test'));
  assert.ok(!JSON.stringify(profiles).includes('SENTRY_AUTH_TOKEN'));
  process.env.EAS_BUILD_PROFILE='recovery';
  assert.deepEqual(configure({config}).plugins,config.plugins);
 }finally{process.env=original}
});

test('production selects its own channel and Sentry project without any embedded secret',()=>{
 const prod=profiles.production;
 assert.equal(prod.environment,'production');
 assert.equal(prod.channel,'production');
 assert.equal(profiles.preview.environment,'preview');
 assert.equal(prod.env.SENTRY_ORG,'dhushyandh');
 assert.equal(prod.env.SENTRY_PROJECT,'react-native');
 assert.equal(prod.env.EXPO_PUBLIC_SENTRY_DSN,profiles.preview.env.EXPO_PUBLIC_SENTRY_DSN);
 assert.ok(prod.env.EXPO_PUBLIC_SENTRY_DSN.startsWith('https://'));
});
