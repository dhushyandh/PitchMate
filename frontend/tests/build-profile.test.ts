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
