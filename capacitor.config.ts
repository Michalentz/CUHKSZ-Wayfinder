import type { CapacitorConfig } from '@capacitor/cli';

// The Android app is the same offline web app (dist/) in a WebView: no server, nothing sent anywhere.
const config: CapacitorConfig = {
  appId: 'app.cuhkszwayfinder',
  appName: 'CUHK-SZ Wayfinder',
  webDir: 'dist',
  android: { backgroundColor: '#cfe6f5' },
  plugins: { SystemBars: { insetsHandling: 'native' } },
};

export default config;
