import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The browser calls /api on the Vite server, which forwards it to Express.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.js',
    // npm run test:coverage (SCRUM-63). Only app code counts, not test helpers.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/test/**', 'src/test-setup.js', 'src/main.jsx'],
      reporter: ['text-summary', 'text', 'html'],
    },
  },
});
