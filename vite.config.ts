import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/web',
  plugins: [react()],
  worker: { format: 'es' },
  build: { outDir: '../../dist', emptyOutDir: true, target: 'safari18' },
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
})
