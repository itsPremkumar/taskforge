import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  define: {
    // Expose the current Vite mode to the app at build time so the runtime
    // base-URL resolution can fall back to a sensible default per environment.
    __TASKFORGE_MODE__: JSON.stringify(mode),
  },
  server: {
    // Proxy the core engine API during local dev. The real API origin is
    // configurable via env var; falls back to localhost:8080.
    proxy: {
      '/api': {
        target: process.env.TASKFORGE_API_URL || 'http://localhost:8080',
        changeOrigin: true,
        ws: true,
      },
    },
    port: 5173,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./tests/setupTests.ts'],
    css: true,
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['tests/e2e/**', '**/*.spec.ts', 'node_modules/'],
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    coverage: {
      provider: 'istanbul',
      reporter: ['text', 'lcov', 'html'],
      exclude: ['node_modules/', 'tests/', '**/*.d.ts', 'vite.config.ts'],
    },
  },
}))
