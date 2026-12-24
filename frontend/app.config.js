// Only an explicitly requested recovery build can bypass normal startup.
// Never use public dotenv values to select the native build mode.
module.exports = ({ config }) => {
  const recovery = process.env.EAS_BUILD_PROFILE === 'recovery';
  return {
    ...config,
    extra: { ...config.extra, recovery },
    ...(recovery ? {
      name: 'PitchMate Recovery',
      updates: { ...config.updates, enabled: false },
    } : {}),
  };
};
