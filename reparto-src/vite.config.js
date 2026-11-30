import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// Solo per "npm run dev": gli strumenti leggono i dati da ../../data/ rispetto alla
// pagina pubblicata (strumenti/reparto/). In sviluppo quella cartella non esiste,
// quindi servo qui i file della cartella data/ del sito all'indirizzo /data/.
const datiDelSito = {
  name: 'dati-del-sito',
  configureServer(server) {
    server.middlewares.use('/data', (req, res, next) => {
      const file = path.join(__dirname, '..', 'data', path.basename(req.url.split('?')[0]))
      if (!file.endsWith('.json') || !fs.existsSync(file)) return next()
      res.setHeader('Content-Type', 'application/json')
      fs.createReadStream(file).pipe(res)
    })
  },
}

// La sezione "Reparto" viene costruita dentro il sito statico, in strumenti/reparto/.
// - base './' : tutti i percorsi sono relativi, quindi funziona su GitHub Pages,
//   nell'app Android (file locali) e in qualunque sottocartella.
// - nomi dei file fissi (reparto.js): il service worker del sito può tenerli in
//   cache per l'uso offline senza dover cambiare elenco a ogni build.
export default defineConfig({
  base: './',
  plugins: [react(), datiDelSito],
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
