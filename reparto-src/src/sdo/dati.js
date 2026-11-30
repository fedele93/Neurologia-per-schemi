// Carica una sola volta i dati ICD-9-CM dalla cartella data/ del sito (gli stessi file
// usati finora dallo strumento SDO; il service worker li tiene in cache per l'uso offline).
import { creaSdo } from './motore'

// la sezione vive in strumenti/reparto/: i dati sono due cartelle più su
const BASE_DATI = new URL('../../data/', new URL('./', location.href)).href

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
