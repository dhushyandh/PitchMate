const {getSentryExpoConfig:getDefaultConfig}=require('@sentry/react-native/metro');
const path=require('path');
const config=getDefaultConfig(__dirname);
config.watchFolders=[...new Set([...(config.watchFolders||[]),path.resolve(__dirname,'..','shared')])];
module.exports=config;
