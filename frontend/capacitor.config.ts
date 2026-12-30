import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.techzenpathshala.app',
  appName: 'Tech Zen पाठशाला',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'tzp-website.onrender.com',
      'tzp-website.pages.dev',
      'view.officeapps.live.com',
      'docs.google.com',
      '*.backblazeb2.com',
    ],
  },
  android: {
    backgroundColor: '#FFF8EB',
    allowMixedContent: false,
  },
};

export default config;
