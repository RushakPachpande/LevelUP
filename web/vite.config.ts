import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { fileURLToPath } from 'url';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url)), './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)([\\/]|$)/,
            },
            {
              name: 'query',
              test: /node_modules[\\/]@tanstack[\\/]react-query/,
            },
            {
              name: 'motion',
              test: /node_modules[\\/](framer-motion|motion)([\\/]|$)/,
            },
            {
              name: 'radix',
              test: /node_modules[\\/](@radix-ui|radix-ui)([\\/]|$)/,
            },
            {
              name: 'date',
              test: /node_modules[\\/](date-fns|react-day-picker)([\\/]|$)/,
            },
          ],
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
