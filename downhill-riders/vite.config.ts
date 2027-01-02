import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  // Relative URLs so the same build works on a sub-path, in a Capacitor WebView and on a static host.
  base: './',
  plugins: [
    react(),
    // `--mode embed` builds for hosts that forbid service workers (sandboxed frames, Capacitor).
    VitePWA({
      disable: mode === 'embed',
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Downhill Riders',
        short_name: 'Downhill',
        description: 'Ride fast. Slide hard. Master the road.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#0e2a63',
        theme_color: '#0e2a63',
        start_url: './',
        scope: './',
        categories: ['games', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2}'], maximumFileSizeToCacheInBytes: 4_000_000 },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
}));
