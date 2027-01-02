import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4173', browserName: 'chromium', reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'UTC', serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [...[320,390,430,1280].map(width => ({ name: String(width), use: { viewport: { width, height: width === 1280 ? 900 : 844 }, hasTouch: width !== 1280, deviceScaleFactor: 1 } })), { name: 'webkit-390', use: { browserName: 'webkit' as const, viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 } }],
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: false, env: { VITE_SUPABASE_URL: 'http://127.0.0.1:4173/mock-auth', VITE_SUPABASE_ANON_KEY: 'test-only', VITE_API_URL: '/api/exec' } },
})
