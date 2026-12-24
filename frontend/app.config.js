// A rescue install must always launch its embedded code, even with a cached OTA.
module.exports = ({ config }) => process.env.EXPO_PUBLIC_RECOVERY === '1'
  ? { ...config, updates: { ...config.updates, enabled: false } }
  : config;
