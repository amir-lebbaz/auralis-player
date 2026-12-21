import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.navsound.studio',
  appName: 'Auralis',
  webDir: 'dist',
  backgroundColor: '#050507',
  android: {
    backgroundColor: '#050507',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
