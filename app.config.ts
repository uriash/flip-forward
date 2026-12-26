import type { ConfigContext, ExpoConfig } from 'expo/config';

// Extends app.json. Once EXPO_PUBLIC_WEB_URL is set, forwarded https links open the app when installed.
export default ({ config }: ConfigContext): ExpoConfig => {
  const url = process.env.EXPO_PUBLIC_WEB_URL;
  if (!url) return config as ExpoConfig;
  const host = new URL(url).host;
  return {
    ...(config as ExpoConfig),
    ios: { ...config.ios, associatedDomains: [`applinks:${host}`] },
    android: {
      ...config.android,
      intentFilters: [{
        action: 'VIEW', autoVerify: true, category: ['BROWSABLE', 'DEFAULT'],
        data: [{ scheme: 'https', host, pathPrefix: '/f/' }],
      }],
    },
  };
};
