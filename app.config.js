const { existsSync } = require('node:fs');

// app.json holds the config; this only adds the Firebase file for Android push
// (FCM) when it is present, so builds without it still work.
const GOOGLE_SERVICES = './google-services.json';

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(existsSync(GOOGLE_SERVICES) ? { googleServicesFile: GOOGLE_SERVICES } : {}),
  },
});
