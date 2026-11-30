import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// La sezione "Reparto" viene costruita dentro il sito statico, in strumenti/reparto/.
// - base './' : tutti i percorsi sono relativi, quindi funziona su GitHub Pages,
//   nell'app Android (file locali) e in qualunque sottocartella.
// - nomi dei file fissi (reparto.js): il service worker del sito può tenerli in
//   cache per l'uso offline senza dover cambiare elenco a ogni build.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true },
  build: {
    outDir: '../strumenti/reparto',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/reparto.js',
        chunkFileNames: 'assets/reparto-supabase.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
