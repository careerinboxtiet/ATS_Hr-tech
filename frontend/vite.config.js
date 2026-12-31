import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // Like /ats/ when the app is one of several on a website.
    base: env.BASE_PATH || '/',
    plugins: [react()],
    server: {
      port: Number(env.WEB_PORT || 5173),
      strictPort: true,
      proxy: { '/api': env.API_URL || 'http://localhost:3000' },
    },
  };
});
