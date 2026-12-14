import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Permite importar con "@/..." en lugar de rutas relativas largas.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    // El archivo principal (React, router, validación, tiempo real) pesa ~190 KB comprimido:
    // se usa desde el login, así que no conviene partirlo más. Las pantallas ya se cargan aparte.
    chunkSizeWarningLimit: 700,
  },
  server: {
    port: 5173,
    // En desarrollo, las llamadas a /api se reenvían al backend NestJS.
    proxy: {
      '/api': { target: 'http://localhost:3006', changeOrigin: true },
      // Tiempo real (Socket.IO usa WebSockets)
      '/socket.io': { target: 'http://localhost:3006', ws: true, changeOrigin: true },
    },
  },
});
