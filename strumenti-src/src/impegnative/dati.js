// Carica una sola volta il catalogo regionale e i file curati dalla cartella data/ del sito
// (gli stessi usati finora dallo strumento Impegnative; il service worker li tiene in cache).
import { creaImp } from './motore'

// Dove sono i dati: di norma due cartelle sopra la pagina (sito: strumenti/reparto/ → data/).
// Un'app che riusa questi strumenti altrove indica la propria cartella con VITE_DATI (es. "./data/").
const BASE_DATI = new URL(import.meta.env.VITE_DATI || '../../data/', new URL('./', location.href)).href

async function json(nome, facoltativo) {
  try {
    const r = await fetch(BASE_DATI + nome)
    if (!r.ok) throw new Error('HTTP ' + r.status + ' su ' + nome)
    return await r.json()
  } catch (e) {
    if (facoltativo) return null
    throw e
  }
}

let promessa = null
export function caricaImp() {
  if (!promessa) {
    // il catalogo è indispensabile; gli altri sono facoltativi: senza, l'app funziona con meno informazioni
    promessa = Promise.all([
      json('catalogo_puglia.json'), json('sinonimi.json', true), json('strutture.json', true),
      json('percorsi.json', true), json('discipline.json', true),
    ]).then(([catalogo, sinonimi, strutture, percorsi, discipline]) => creaImp({ catalogo, sinonimi, strutture, percorsi, discipline }))
    promessa.catch(() => { promessa = null })
  }
  return promessa
}
