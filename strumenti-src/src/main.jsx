import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Sdo from './sdo/Sdo'
import Impegnative from './impegnative/Impegnative'
import { TestataPagina, leggiLocale, scriviLocale } from './strumenti/comuni'
// gli stili viaggiano dentro il file JavaScript: così la pagina è fatta di due soli file
// (index.html + strumenti.js) e si aggiorna tutta insieme
import base from './base.css?inline'
import stiliStrumenti from './strumenti/strumenti.css?inline'

// =====================================================================
//  Pagina degli strumenti amministrativi di "Neurologia per schemi":
//    …/strumenti/codici/index.html#sdo          Codici SDO (ICD-9-CM e ICD-10)
//    …/strumenti/codici/index.html#impegnative  Impegnative e codici prestazioni – Puglia
//  Qui gli strumenti lavorano in "ricerca libera": nessun paziente, nessun dato
//  personale. La cartella dei codici e la lista delle prestazioni in corso restano
//  nel browser (localStorage), come preferiti e pacchetti.
//  Gli stessi strumenti sono riusati dall'app "Neuro Reparto" (repository MoNeuro),
//  dove possono essere legati a un paziente.
// =====================================================================

const foglio = document.createElement('style')
foglio.textContent = base + stiliStrumenti
document.head.appendChild(foglio)

const INDICE = '../../index.html'
const CHIAVE_SDO = 'sdo:cartella', CHIAVE_IMPEGNATIVE = 'impegnative:lista'
const strumentoDaIndirizzo = () => { const h = location.hash.slice(1); return h === 'sdo' || h === 'impegnative' ? h : '' }

function App() {
  const [strumento, setStrumento] = useState(strumentoDaIndirizzo)
  useEffect(() => {
    const h = () => setStrumento(strumentoDaIndirizzo())
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  // "indietro" torna all'indice del sito
  const chiudi = () => { location.href = INDICE }

  if (strumento === 'sdo') {
    return <Sdo cartellaIniziale={leggiLocale(CHIAVE_SDO, null)} salva={(c) => scriviLocale(CHIAVE_SDO, c)} chiudi={chiudi} />
  }
  if (strumento === 'impegnative') {
    return <Impegnative listaIniziale={leggiLocale(CHIAVE_IMPEGNATIVE, null)} salva={(l) => scriviLocale(CHIAVE_IMPEGNATIVE, l)} chiudi={chiudi} />
  }
  return (
    <div className="pagina sdo">
      <TestataPagina titolo="Strumenti amministrativi" sotto="Neurologia per schemi" chiudi={chiudi} />
      <a className="scelta-strumento" href="#sdo">
        <span className="simbolo">🏷</span>
        <span className="cresce"><b>Codici SDO</b><br /><span className="grigio piccolo">ICD-9-CM per la neurologia, con ricerca anche in ICD-10, scenari e controlli</span></span>
        <span className="freccia">›</span>
      </a>
      <a className="scelta-strumento" href="#impegnative">
        <span className="simbolo">📝</span>
        <span className="cresce"><b>Impegnative</b><br /><span className="grigio piccolo">Dicitura e codici del catalogo regionale Puglia, percorsi, testo da copiare</span></span>
        <span className="freccia">›</span>
      </a>
      <a className="torna" href={INDICE}>← Torna alla home</a>
    </div>
  )
}

// key: cambiando strumento si riparte da capo (ognuno legge il proprio stato salvato)
function Radice() {
  const [k, setK] = useState(location.hash)
  useEffect(() => {
    const h = () => setK(location.hash)
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  return <App key={k} />
}

createRoot(document.getElementById('root')).render(<Radice />)
