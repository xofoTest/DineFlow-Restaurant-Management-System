import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', setupFiles: './src/test-setup.js', css: false },
  server: { proxy: { '/api': 'http://localhost:3001' } },
});
