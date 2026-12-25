const { build } = require('./eas.json');

// Only include these public mobile values. Never put the whole profile in extra.
const fields = {
  url: 'EXPO_PUBLIC_SUPABASE_URL',
  key: 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  api: 'EXPO_PUBLIC_API_URL',
  google: 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
};

function publicCloud(profile) {
  const names = Object.values(fields);
  const defaults = build[profile]?.env ?? build.preview.env;
  const shared = ['preview', 'development', 'production'].every(name =>
    names.every(k => build[name].env[k] === defaults[k]));
  const supplied = k => process.env[k]?.trim();
  const custom = names.some(k => supplied(k) && supplied(k) !== defaults[k]);
  // An update export can run outside EAS Build. Do not mix different projects.
  const safeDefault = !custom && (shared || Boolean(build[profile]?.env));
  const cloud = Object.fromEntries(Object.entries(fields).map(([field, k]) =>
    [field, supplied(k) || (safeDefault ? defaults[k] : '')]));
  if (!cloud.key?.startsWith('sb_publishable_') || !Object.values(cloud).every(Boolean)) {
    throw new Error('Incomplete PitchMate mobile configuration. Provide all four public settings and a Supabase publishable key.');
  }
  return cloud;
}

module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  const recovery = profile === 'recovery';
  return {
    ...config,
    plugins: !recovery && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT ? [...config.plugins, ['@sentry/react-native/expo',{organization:process.env.SENTRY_ORG,project:process.env.SENTRY_PROJECT}]] : config.plugins,
    extra: { ...config.extra, recovery, cloud: recovery ? null : publicCloud(profile) },
    ...(recovery ? {
      name: 'PitchMate Recovery',
      updates: { ...config.updates, enabled: false },
    } : {}),
  };
};
