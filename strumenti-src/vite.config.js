import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// Gli strumenti "Codici SDO" e "Impegnative" vengono costruiti dentro il sito statico,
// in strumenti/codici/.
// - base './' : percorsi relativi, quindi funziona su GitHub Pages, nell'app Android
//   (file locali) e in qualunque sottocartella.
// - nome del file fisso (assets/strumenti.js): il service worker del sito lo tiene in
//   cache per l'uso offline senza cambiare elenco a ogni costruzione.

// Solo per "npm run dev": gli strumenti leggono i dati da ../../data/ rispetto alla pagina
// pubblicata. In sviluppo quella cartella non esiste: servo qui data/ all'indirizzo /data/.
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

export default defineConfig({
  base: './',
  plugins: [react(), datiDelSito],
  server: { host: true },
  build: {
    outDir: '../strumenti/codici',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/strumenti.js',
        chunkFileNames: 'assets/strumenti-[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
