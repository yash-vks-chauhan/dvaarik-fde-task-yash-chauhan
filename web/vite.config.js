import { defineConfig } from 'vite';

// `npm run dev` serves the page and hands the API to the Python server on :8000.
const api = { target: process.env.API_URL || 'http://127.0.0.1:8000', changeOrigin: true };
export default defineConfig({
  server: { proxy: { '/chat': api, '/api': api, '/leads': api, '/crm': api, '/brochure.pdf': api } },
});
