/// <reference types="vitest" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore no @types/node in this project
import { existsSync } from 'node:fs';
import { ogPlugin } from './vite.og';

// Without either target the Submit page shows "Submissions are not open yet"; say so at build time.
const warnNoSubmitTarget = (mode: string): Plugin => ({
  name: 'warn-no-submit-target',
  buildStart() {
    const env = loadEnv(mode, '.', 'VITE_');
    if (!env.VITE_SUBMIT_EMAIL && !env.VITE_SUBMIT_REPO)
      this.warn('Neither VITE_SUBMIT_EMAIL nor VITE_SUBMIT_REPO is set: the Submit page will say submissions are not open yet.');
  },
});

export default defineConfig(({ mode, command }) => ({
  plugins: [
    react(),
    ...(command === 'build' ? [warnNoSubmitTarget(mode)] : []),
    ogPlugin(loadEnv(mode, '.', 'VITE_').VITE_SITE_URL ?? '', existsSync('public/og.png')),
  ],
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.{ts,tsx}'] },
}));
