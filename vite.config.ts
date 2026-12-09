/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'pieces/*.svg', 'icons/*.png'],
      manifest: {
        id: './',
        name: 'MoveMentor',
        short_name: 'MoveMentor',
        description: 'Your coach for every move: learn chess from zero with a coach, bots and puzzles.',
        theme_color: '#0f1a2b',
        background_color: '#0f1a2b',
        display: 'standalone',
        // Phones hold a chess app upright; the layout is built for that.
        orientation: 'portrait',
        categories: ['education', 'games'],
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Long-press the app icon (Android) to jump straight in.
        shortcuts: [
          { name: 'Daily Puzzle', url: './#/puzzles/daily', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Rated puzzles', url: './#/puzzles/rated', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Play a bot', url: './#/play', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // wasm: the Stockfish engine, so coaching works offline. json: the puzzle set (about 5 MB),
        // so puzzles work offline too.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm,json}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Phase 6: shows the server's reminder notifications (Web Push) and opens the app on a tap.
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  worker: { format: 'es' },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120000,
  },
});
