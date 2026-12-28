import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

const certFile = path.resolve(__dirname, '.certs/dev-cert.pem');
const keyFile = path.resolve(__dirname, '.certs/dev-key.pem');
const useHttps = process.env.VITE_HTTPS === 'true' && fs.existsSync(certFile) && fs.existsSync(keyFile);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-query': ['@tanstack/react-query'],
          'vendor-icons': ['lucide-react'],
          'vendor-maps': ['leaflet', 'react-leaflet'],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    ...(useHttps ? { https: { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) } } : {}),
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});
