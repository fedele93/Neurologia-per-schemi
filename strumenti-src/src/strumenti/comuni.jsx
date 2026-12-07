// Pezzi condivisi dagli strumenti a tutto schermo (SDO, Impegnative, Consulenze).
import { useState } from 'react'

/** copia negli appunti: API moderna, con ripiego per i casi in cui non è disponibile */
export async function copiaNegliAppunti(testo) {
  try { await navigator.clipboard.writeText(testo); return true } catch {
    const a = document.createElement('textarea')
    a.value = testo
    a.style.position = 'fixed' // evita lo "scatto" di scorrimento sul telefono
    document.body.appendChild(a)
    a.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(a)
    return ok
  }
}

/** pulsante largo che copia un testo e per un attimo dice "Copiato ✓" */
export function BottoneCopia({ etichetta, testo, className, disabled }) {
  const [esito, setEsito] = useState(null)
  return (
    <button type="button" disabled={disabled} className={`btn-largo ${className || ''} ${esito === true ? 'copiato' : ''}`} onClick={async () => {
      setEsito(await copiaNegliAppunti(typeof testo === 'function' ? testo() : testo))
      setTimeout(() => setEsito(null), 1500)
    }}>{esito === null ? etichetta : esito ? 'Copiato ✓' : 'Copia non riuscita'}</button>
  )
}

/** testata delle schermate a tutto schermo: ‹ indietro, titolo, sottotitolo */
export function TestataPagina({ titolo, sotto, chiudi, rif, children }) {
  return (
    <header className="pagina-testa" ref={rif}>
      <button className="icona" onClick={chiudi} aria-label="Indietro">‹</button>
      <div className="cresce">
        <h1>{titolo}</h1>
        {sotto && <p className="grigio piccolo">{sotto}</p>}
      </div>
      {children}
    </header>
  )
}

// preferenze salvate sul dispositivo (non legate a un paziente)
export const leggiLocale = (k, vuoto) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? vuoto } catch { return vuoto } }
export const scriviLocale = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignora */ } }
