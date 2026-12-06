// Carica una sola volta i dati ICD-9-CM dalla cartella data/ del sito (gli stessi file
// usati finora dallo strumento SDO; il service worker li tiene in cache per l'uso offline).
import { creaSdo, creaIcd10 } from './motore'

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

// ---------- ICD-10 ----------
let promessaEquivalenze = null
/** ICD-9 → ICD-10 (soli codici): file piccolo, serve a mostrare l'ICD-10 nella cartella. Nullo se non disponibile. */
export function caricaEquivalenze() {
  if (!promessaEquivalenze) promessaEquivalenze = json('icd9_a_icd10.json', true)
  return promessaEquivalenze
}
let promessaIcd10 = null
/** elenco completo ICD-10-CM con le corrispondenze ICD-9: file grande, caricato solo quando serve */
export function caricaIcd10(sdo) {
  if (!promessaIcd10) {
    promessaIcd10 = json('icd10cm.json').then((dati) => creaIcd10(sdo, dati))
    promessaIcd10.catch(() => { promessaIcd10 = null })
  }
  return promessaIcd10
}

let promessa = null
/** restituisce (in modo asincrono) l'oggetto "sdo" pronto per motore.js */
export function caricaSdo() {
  if (!promessa) {
    promessa = Promise.all([
      json('icd9cm_diagnosi.json'), json('icd9cm_procedure.json'),
      json('sdo_sinonimi.json', true), json('sdo_scenari.json', true), json('sdo_regole.json', true),
    ]).then(([diagnosi, procedure, sinonimi, scenari, regole]) => creaSdo({ diagnosi, procedure, sinonimi, scenari, regole }))
    promessa.catch(() => { promessa = null })                // se fallisce, si potrà riprovare
  }
  return promessa
}
