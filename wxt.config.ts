import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  // Persistent Chromium profile for `npm run dev` so Abu stays logged in
  // between runs. Gitignored; never shipped.
  runner: {
    chromiumProfile: '.wxt/chrome-dev-profile',
    keepProfileChanges: true,
  },
  manifest: {
    name: 'VU LMS Plus',
    description:
      'Unofficial student tool for the VU LMS. Not affiliated with Virtual University.',
    version: '0.0.1',
    // Minimal permissions: storage for settings and sync state. LMS access
    // comes from content_scripts matches only (no host permission). The AI
    // host is requested as an OPTIONAL permission when the student saves
    // their provider in Settings — never at install. Chrome (MV3) reads
    // optional_host_permissions, Firefox (MV2) reads optional_permissions.
    permissions: ['storage'],
    optional_host_permissions: ['*://*/*'],
    // dashboard.html is embedded as an iframe by the Home overlay (M5 e).
    // Exposed to the LMS origin only; localhost added for dev builds below.
    web_accessible_resources: [
      {
        resources: ['dashboard.html', 'fonts/jetbrains-mono.woff2'],
        matches: ['https://vulms.vu.edu.pk/*'],
      },
    ],
  },
  hooks: {
    // http://localhost/* (local fixtures) only in dev builds. `mode` is
    // 'development' only for `wxt` (dev) and `wxt build --mode development`.
    'build:manifestGenerated': (wxt, manifest) => {
      // Firefox (MV2) spells the optional AI-host permission differently.
      if (wxt.config.browser === 'firefox') {
        (manifest as Record<string, unknown>)['optional_permissions'] = ['*://*/*'];
      }
      if (wxt.config.mode !== 'development') return;
      for (const cs of manifest.content_scripts ?? []) {
        if (cs.matches?.includes('https://vulms.vu.edu.pk/*')) {
          cs.matches.push('http://localhost/*');
        }
      }
      for (const war of manifest.web_accessible_resources ?? []) {
        if (typeof war === 'object' && war.matches?.includes('https://vulms.vu.edu.pk/*')) {
          war.matches.push('http://localhost/*');
        }
      }
    },
  },
});
