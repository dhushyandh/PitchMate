// Publish only on an explicit request. Upload maps before distributing this exact export.
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const load = createRequire(import.meta.url);

export function verifyMaps(dir) {
  const root = join(dir, '_expo/static/js/android');
  const bundles = readdirSync(root).filter(name => /\.(hbc|js)$/.test(name));
  if (!bundles.length) throw Error('No Android bundles found');
  return bundles.map(name => {
    const file = join(root, name);
    const map = JSON.parse(readFileSync(file + '.map', 'utf8'));
    const id = map.debugId || map.debug_id;
    if (!id || !map.mappings || !map.sources?.length || !readFileSync(file).includes(id))
      throw Error('Missing or mismatched debug ID or source map for ' + name);
    return id;
  });
}

function run(command, args, env) {
  const child = spawnSync(command, args, { env, stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error('Release step failed. Check the preceding output.');
}

function main([profile, flag, message, ...extra]) {
  if (!['preview','production'].includes(profile)) throw Error('Choose preview or production');
  if (flag === '--check' && message && !extra.length) {
    console.log('Verified Android debug IDs', verifyMaps(message));
    return;
  }
  if (flag !== '--publish' || !message?.trim() || extra.length) throw Error('Expected --publish "message"');
  if (!process.env.SENTRY_AUTH_TOKEN?.trim()) throw Error('Missing SENTRY_AUTH_TOKEN in the publishing environment');
  const config = load('../eas.json').build[profile];
  if (profile !== config.environment || profile !== config.channel) throw Error('Release target mismatch');
  const env = {...process.env, ...config.env, EAS_BUILD_PROFILE:profile, EXPO_NO_DOTENV:'1'};
  delete env.SENTRY_AUTH_TOKEN;
  const dir = mkdtempSync(join(tmpdir(),'pitchmate-ota-'));
  try {
    run(process.execPath,[load.resolve('expo/bin/cli'),'export','--platform','android','--source-maps','--output-dir',dir],env);
    console.log('Verified Android debug IDs',verifyMaps(dir));
    run(process.execPath,[load.resolve('@sentry/react-native/scripts/expo-upload-sourcemaps.js'),dir],
      {...env, SENTRY_URL:'https://sentry.io/', SENTRY_AUTH_TOKEN:process.env.SENTRY_AUTH_TOKEN});
    run(process.execPath,[process.env.npm_execpath,'exec','--yes','--package=eas-cli@28.5.0','--','eas','update',
      '--platform','android','--channel',profile,'--environment',profile,'--skip-bundler','--input-dir',dir,'--message',message],env);
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
