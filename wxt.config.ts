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
  },
  hooks: {
    // http://localhost/* (local fixtures) only in dev builds. `mode` is
    // 'development' only for `wxt` (dev) and `wxt build --mode development`.
    'build:manifestGenerated': (wxt, manifest) => {
      if (wxt.config.mode !== 'development') return;
      for (const cs of manifest.content_scripts ?? []) {
        if (cs.matches?.includes('https://vulms.vu.edu.pk/*')) {
          cs.matches.push('http://localhost/*');
        }
      }
    },
  },
});
