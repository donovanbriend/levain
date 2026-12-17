import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// En développement, l'API tourne sur :3012 (npm run dev à la racine).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3012', '/healthz': 'http://localhost:3012' } },
})
