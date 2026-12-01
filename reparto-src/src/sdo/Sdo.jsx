import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { caricaSdo, caricaEquivalenze, caricaIcd10 } from './dati'
import * as M from './motore'
import { BottoneCopia, TestataPagina, leggiLocale, scriviLocale } from '../strumenti/comuni'

// =====================================================================
//  Codici SDO (ICD-9-CM): interfaccia.
//  Tre schede: Cerca, Scenari, Cartella. La "cartella" è l'elenco dei codici
//  in compilazione; chi apre questo componente decide dove viene salvata:
//  nella scheda di un paziente oppure nella ricerca libera.
// =====================================================================

const CHIAVE_PREF = 'sdo:preferiti', CHIAVE_PACCH = 'sdo:pacchetti', CHIAVE_CLASSE = 'sdo:classificazione'
const leggi = leggiLocale, scrivi = scriviLocale

/**
 * @param paziente          paziente a cui appartiene la cartella (assente = ricerca libera)
 * @param cartellaIniziale  { principale, secondarie, procedure }
 * @param salva             chiamata a ogni modifica con la cartella nuova
 * @param attivita          attività del paziente già eseguite: servono a proporre le procedure
 */
export default function Sdo({ paziente, cartellaIniziale, salva, attivita = [], chiudi }) {
  const [sdo, setSdo] = useState(null)
  const [erroreDati, setErroreDati] = useState(null)
  const [tab, setTab] = useState(paziente && M.contaCodici(cartellaIniziale) > 0 ? 'cartella' : 'cerca')
  const [query, setQuery] = useState('')
  const [filtro, setFiltro] = useState('tutti')
  // Classificazione con cui si CERCA: 'icd9' oppure 'icd10'. La cartella resta sempre in ICD-9-CM
  // (è quello che va nella SDO) e mostra l'ICD-10 accanto a ogni diagnosi.
  const [classe, setClasse] = useState(() => (leggi(CHIAVE_CLASSE, 'icd9') === 'icd10' ? 'icd10' : 'icd9'))
  const [equivalenze, setEquivalenze] = useState(null) // ICD-9 → ICD-10, soli codici (file piccolo)
  const [icd10, setIcd10] = useState(null)             // elenco completo ICD-10 (file grande, caricato quando serve)
  const [erroreIcd10, setErroreIcd10] = useState(null)
  const [cartella, setCartella] = useState(M.CARTELLA_VUOTA)
  const [msg, setMsg] = useState('')
  const [preferiti, setPreferiti] = useState(() => new Set(leggi(CHIAVE_PREF, [])))
  const [pacchetti, setPacchetti] = useState(() => leggi(CHIAVE_PACCH, {}))
  const [pacchettoScelto, setPacchettoScelto] = useState('')
  const [filtroScenari, setFiltroScenari] = useState('')
  const [scenariAperti, setScenariAperti] = useState(() => new Set())
  const cima = useRef()

  useEffect(() => {
    let vivo = true
    caricaSdo().then((s) => {
      if (!vivo) return
      setSdo(s)
      setCartella(M.pulisciCartella(s, cartellaIniziale)) // scarta codici non più esistenti
    }).catch((e) => vivo && setErroreDati(e))
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ICD-10: le corrispondenze (piccole) subito; l'elenco completo quando si cerca in ICD-10 o si apre la cartella
  useEffect(() => { caricaEquivalenze().then(setEquivalenze) }, [])
  const serveIcd10 = Boolean(sdo) && (classe === 'icd10' || tab === 'cartella')
  useEffect(() => {
    if (!serveIcd10 || icd10) return
    let vivo = true
    setErroreIcd10(null)
    caricaIcd10(sdo).then((x) => vivo && setIcd10(x)).catch((e) => vivo && setErroreIcd10(e))
    return () => { vivo = false }
  }, [serveIcd10, icd10, sdo])
  function scegliClasse(c) { setClasse(c); scrivi(CHIAVE_CLASSE, c); setMsg('') }

  /** applica il risultato di una funzione del motore: { cartella, msg } */
  function applica(r) {
    if (r.msg) setMsg(r.msg)
    if (r.cartella !== cartella) { setCartella(r.cartella); salva(r.cartella) }
  }
  /** come applica, ma se la diagnosi è entrata in cartella ricorda l'ICD-10 con cui è stata cercata */
  function applicaDa10(r, c9, c10) {
    const dentro = r.cartella.principale === c9 || r.cartella.secondarie.indexOf(c9) !== -1
    applica(c10 && dentro ? { ...r, cartella: M.conIcd10(r.cartella, c9, c10) } : r)
  }
  const az = {
    principale: (c, da10) => applicaDa10(M.impostaPrincipale(sdo, cartella, c), c, da10),
    secondaria: (c, da10) => applicaDa10(M.aggiungiSecondaria(sdo, cartella, c), c, da10),
    icd10: (c9, c10) => applica({ cartella: M.conIcd10(cartella, c9, c10), msg: '' }),
    procedura: (c) => applica(M.aggiungiProcedura(sdo, cartella, c)),
    rimuovi: (tipo, c) => applica(M.rimuovi(cartella, tipo, c)),
    sposta: (tipo, c, d) => applica(M.sposta(cartella, tipo, c, d)),
    preferito(v) {
      const k = M.chiave(v.tipo, v.c)
      const n = new Set(preferiti)
      if (n.has(k)) n.delete(k); else n.add(k)
      setPreferiti(n)
      scrivi(CHIAVE_PREF, [...n])
    },
    sottoCodici(c) { setQuery(c + '.'); vai('cerca') },
  }
  function vai(nome) {
    setTab(nome)
    cima.current?.scrollIntoView()
  }

  const trovate = useMemo(() => (sdo && query.trim() ? M.cerca(sdo, query, filtro) : []), [sdo, query, filtro])
  // la ricerca in ICD-10 scorre 74.000 codici: la faccio su un valore "differito", così la tastiera non si impunta
  const queryLenta = useDeferredValue(query)
  const trovate10 = useMemo(() => (icd10 && classe === 'icd10' && queryLenta.trim() ? M.cercaIcd10(icd10, queryLenta, filtro === 'neuro') : []),
    [icd10, classe, queryLenta, filtro])
  const testoLibero = useMemo(() => {
    if (!sdo) return []
    const q = query.trim()
    const tokens = M.normalizza(q).split(/\s+/).filter(Boolean)
    return tokens.length >= 3 || /[,;+]/.test(q) ? M.analizzaTestoLibero(sdo, q) : []
  }, [sdo, query])
  const esiti = useMemo(() => (sdo ? M.controlla(sdo, cartella) : []), [sdo, cartella])
  const manca = useMemo(() => (sdo ? M.cosaManca(sdo, cartella) : null), [sdo, cartella])
  const daAttivita = useMemo(() => (sdo && paziente ? M.procedureDaAttivita(sdo, attivita, cartella) : []), [sdo, paziente, attivita, cartella])

  const nCodici = M.contaCodici(cartella)
  const errori = esiti.filter((e) => e.livello === 'errore').length

  // ------------------------------------------------------------ pezzi
  const Badges = ({ v }) => {
    const st = M.statoInCartella(cartella, v)
    return (
      <span>
        {v.tipo === 'diag' ? <span className="badge diag">Diagnosi</span> : <span className="badge proc">Procedura</span>}
        {v.neuro && v.tipo === 'diag' && <span className="badge neuro">Neuro</span>}
        {v.v && <span className="badge v">Codice V</span>}
        {v.e && <span className="badge e">Codice E</span>}
        {!v.t && <span className="badge nt">Serve la {v.c.replace('.', '').length >= 4 ? '5ª' : '4ª'} cifra</span>}
        {st && <span className="badge in-cartella">In cartella: {st}</span>}
        {preferiti.has(M.chiave(v.tipo, v.c)) && <span className="badge pref">★ preferito</span>}
      </span>
    )
  }
  const Scheda = ({ v }) => (
    <div className={`scheda ${v.t ? '' : 'non-terminale'}`}>
      <div className="riga-cod"><span className={`codice ${v.tipo}`}>{v.c}</span><Badges v={v} /></div>
      <div className="descr">{M.frase(v.d)}</div>
      <div className="meta">{v.tipo === 'diag' ? sdo.diagnosi.meta.capitoli[v.cap] : (v.g || 'Procedura')}</div>
      {v.s.length > 0 && <div className="sinonimi-trovati">Anche: {v.s.slice(0, 8).join(', ')}</div>}
      {v.note.map((n, i) => <div key={i} className="nota">{n}</div>)}
      <div className="azioni">
        {!v.t ? (
          <button className="sotto" onClick={() => az.sottoCodici(v.c)}>Mostra i sotto-codici ({v.figli || ''})</button>
        ) : v.tipo === 'diag' ? (
          <>
            <button className="primario" disabled={v.e} onClick={() => az.principale(v.c)}>Principale</button>
            <button onClick={() => az.secondaria(v.c)}>Secondaria</button>
          </>
        ) : (
          <button className="primario" onClick={() => az.procedura(v.c)}>Aggiungi procedura</button>
        )}
        <button className={`stella ${preferiti.has(M.chiave(v.tipo, v.c)) ? 'on' : ''}`} title="Preferito" onClick={() => az.preferito(v)}>★</button>
      </div>
    </div>
  )
  /** risultato della ricerca in ICD-10: il codice ICD-10 e, sotto, i codici ICD-9-CM da mettere nella SDO */
  const Scheda10 = ({ v }) => (
    <div className="scheda scheda-icd10">
      <div className="riga-cod"><span className="codice icd10">{v.c}</span>
        <span>
          <span className="badge icd10">ICD-10</span>
          {v.approssimata && v.i9.length > 0 && <span className="badge v">corrispondenza approssimata</span>}
          {v.combinazione && <span className="badge e">in ICD-9 servono più codici</span>}
        </span>
      </div>
      <div className="descr">{v.d}</div>
      {v.i9.length === 0 ? (
        <div className="nota">Nessuna corrispondenza ICD-9-CM nelle tabelle: cerca la diagnosi in ICD-9.</div>
      ) : (
        <>
          <div className="meta">{v.combinazione ? 'Codici ICD-9-CM da usare insieme:' : v.i9.length > 1 ? 'ICD-9-CM per la SDO (scegli il più adatto):' : 'ICD-9-CM per la SDO:'}</div>
          {v.i9.map((x) => {
            const st = M.statoInCartella(cartella, x)
            return (
              <div key={x.c} className="candidato">
                <span className="codice diag">{x.c}</span>
                <span className="testo">{M.frase(x.d)}{st && <> <span className="badge in-cartella">{st}</span></>}
                  {!x.t && <> <span className="badge nt">serve altra cifra</span></>}</span>
                <span className="mini">
                  {x.t ? (
                    <>
                      <button disabled={x.e} onClick={() => az.principale(x.c, v.c)}>Princ.</button>
                      <button onClick={() => az.secondaria(x.c, v.c)}>Sec.</button>
                    </>
                  ) : <button onClick={() => { scegliClasse('icd9'); az.sottoCodici(x.c) }}>Sotto-codici</button>}
                </span>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
  /** riga "ICD-10" sotto una diagnosi della cartella: il codice e, se ce n'è più d'uno possibile, la scelta */
  const Riga10 = ({ c }) => {
    const { scelto, alternative } = M.icd10Per(cartella, equivalenze, c)
    if (!scelto) return <div className="riga-icd10"><span className="badge icd10">ICD-10</span> <span className="meta">nessuna corrispondenza nelle tabelle</span></div>
    const descr = (k) => icd10?.perCodice[k]?.d || ''
    return (
      <div className="riga-icd10">
        <span className="badge icd10">ICD-10</span>
        {alternative.length > 1 ? (
          <select aria-label={`ICD-10 per ${c}`} value={scelto} onChange={(e) => az.icd10(c, e.target.value)}>
            {alternative.map((k) => <option key={k} value={k}>{k}{descr(k) ? ` – ${descr(k)}` : ''}</option>)}
          </select>
        ) : <span><span className="codice icd10">{scelto}</span> {descr(scelto)}</span>}
      </div>
    )
  }
  const Candidato = ({ v }) => {
    const st = M.statoInCartella(cartella, v)
    return (
      <div className="candidato">
        <span className={`codice ${v.tipo}`}>{v.c}</span>
        <span className="testo">{M.frase(v.d)}{st && <> <span className="badge in-cartella">{st}</span></>}
          {!v.t && <> <span className="badge nt">serve altra cifra</span></>}</span>
        <span className="mini">
          {v.tipo === 'diag' ? (
            <>
              <button disabled={v.e} onClick={() => az.principale(v.c)}>Princ.</button>
              <button onClick={() => az.secondaria(v.c)}>Sec.</button>
            </>
          ) : <button className="proc" onClick={() => az.procedura(v.c)}>Proc.</button>}
        </span>
      </div>
    )
  }
  /** riga con casella: secondaria o procedura da valutare */
  const VoceCheck = ({ tipo, x, attiva, nota }) => {
    const v = M.voceDi(sdo, tipo, x.codice)
    if (!v) return null
    const cambia = (e) => (tipo === 'diag'
      ? (e.target.checked ? az.secondaria(x.codice) : az.rimuovi('secondaria', x.codice))
      : (e.target.checked ? az.procedura(x.codice) : az.rimuovi('procedura', x.codice)))
    return (
      <label className="voce-check">
        <input type="checkbox" checked={attiva} onChange={cambia} />
        <span className="vc-testo">
          <span className={`codice ${tipo === 'proc' ? 'proc' : ''}`}>{x.codice}</span>{' '}
          {x.cc && <span className="badge cc">CC</span>}{M.frase(v.d)}
          {nota && <><br /><span className="vc-nota">{nota}</span></>}
        </span>
      </label>
    )
  }
  const RigaCartella = ({ tipo, c, i, n }) => {
    const v = M.voceDi(sdo, tipo === 'procedura' ? 'proc' : 'diag', c)
    if (!v) return null
    return (
      <div className="riga-cartella">
        <span className="pos">{tipo === 'principale' ? 'P' : i + 1}</span>
        <span className="rc-testo"><span className={`codice ${tipo === 'procedura' ? 'proc' : ''}`}>{c}</span> {M.frase(v.d)}
          {tipo !== 'procedura' && <Riga10 c={c} />}</span>
        <span className="rc-azioni">
          {tipo !== 'principale' && (
            <>
              <button disabled={i === 0} aria-label="Sposta su" onClick={() => az.sposta(tipo, c, -1)}>↑</button>
              <button disabled={i === n - 1} aria-label="Sposta giù" onClick={() => az.sposta(tipo, c, +1)}>↓</button>
            </>
          )}
          <button className="x" aria-label="Rimuovi" onClick={() => az.rimuovi(tipo, c)}>✕</button>
        </span>
      </div>
    )
  }

  // ------------------------------------------------------------ pacchetti (cartelle tipo)
  function salvaPacchetto() {
    const nome = prompt('Nome del pacchetto (es. "ictus + trombolisi"):')
    if (!nome?.trim()) return
    const p = { ...pacchetti, [nome.trim()]: cartella }
    setPacchetti(p); scrivi(CHIAVE_PACCH, p); setMsg('Pacchetto salvato')
  }
  function caricaPacchetto() {
    if (!pacchettoScelto || !pacchetti[pacchettoScelto]) return
    applica({ cartella: M.pulisciCartella(sdo, pacchetti[pacchettoScelto]), msg: 'Pacchetto caricato: ' + pacchettoScelto })
  }
  function eliminaPacchetto() {
    if (!pacchettoScelto || !confirm(`Eliminare il pacchetto "${pacchettoScelto}"?`)) return
    const p = { ...pacchetti }
    delete p[pacchettoScelto]
    setPacchetti(p); scrivi(CHIAVE_PACCH, p); setPacchettoScelto('')
  }

  // ------------------------------------------------------------ schermata
  const scenari = sdo ? (sdo.scenari.scenari || []).filter((s) => {
    const q = M.normalizza(filtroScenari)
    return !q || M.normalizza(s.titolo + ' ' + (s.termini || []).join(' ')).indexOf(q) !== -1
  }) : []

  return (
    <div className="pagina sdo">
      <TestataPagina rif={cima} titolo="Codici SDO" chiudi={chiudi}
        sotto={paziente ? `Cartella di ${paziente.nome}` : 'Ricerca libera · ICD-9-CM'} />

      {erroreDati && (
        <div className="messaggio errore"><strong>Impossibile caricare i codici.</strong><br />
          Alla prima apertura serve la rete (o l'app Android, che li contiene già).<br />
          <small>Dettaglio: {erroreDati.message}</small></div>
      )}
      {!sdo && !erroreDati && <p className="vuoto">Caricamento dei codici…</p>}

      {sdo && (
        <>
          <div className="tab-bar">
            <button className={tab === 'cerca' ? 'attivo' : ''} onClick={() => vai('cerca')}>Cerca</button>
            <button className={tab === 'scenari' ? 'attivo' : ''} onClick={() => vai('scenari')}>Scenari</button>
            <button className={tab === 'cartella' ? 'attivo' : ''} onClick={() => vai('cartella')}>
              Cartella {nCodici > 0 && <span className={`conta ${errori ? 'rosso' : ''}`}>{nCodici}</span>}
            </button>
          </div>
          {msg && <div className="contatore" role="status">{msg}</div>}

          {/* ===================== CERCA ===================== */}
          {tab === 'cerca' && (
            <div>
              <textarea className="ricerca" rows={query.length > 40 ? 3 : 1} value={query} onChange={(e) => { setQuery(e.target.value); setMsg('') }}
                placeholder="Cerca un termine, un codice o scrivi il caso: es. ictus ischemico con disfagia e FA"
                autoComplete="off" autoCapitalize="off" />
              <div className="classificazione" role="group" aria-label="Classificazione con cui cercare">
                <button className={classe === 'icd9' ? 'attivo' : ''} onClick={() => scegliClasse('icd9')}>Cerca in ICD-9</button>
                <button className={classe === 'icd10' ? 'attivo' : ''} onClick={() => scegliClasse('icd10')}>Cerca in ICD-10</button>
              </div>
              <div className="filtri">
                {(classe === 'icd9' ? [['tutti', 'Tutti'], ['diag', 'Diagnosi'], ['proc', 'Procedure'], ['neuro', 'Solo neuro']]
                  : [['tutti', 'Tutte le diagnosi'], ['neuro', 'Solo neuro']]).map(([k, t]) => (
                  <button key={k} className={(classe === 'icd10' && filtro !== 'neuro' ? 'tutti' : filtro) === k ? 'attivo' : ''} onClick={() => setFiltro(k)}>{t}</button>
                ))}
              </div>
              {classe === 'icd10' ? (
                <>
                  {erroreIcd10 && <div className="messaggio errore"><strong>Elenco ICD-10 non caricato.</strong><br />
                    La prima volta serve la rete (pesa qualche MB); l'app Android lo contiene già.<br /><small>Dettaglio: {erroreIcd10.message}</small></div>}
                  {!icd10 && !erroreIcd10 && <p className="vuoto">Caricamento dell'elenco ICD-10…</p>}
                  {icd10 && !query.trim() && (
                    <div className="messaggio">Scrivi un codice ICD-10 (<em>G35</em>, <em>I63.9</em>) o un termine, in italiano o in inglese
                      (<em>sclerosi multipla</em>, <em>stroke</em>). Per ogni codice ICD-10 trovi il codice <strong>ICD-9-CM</strong> corrispondente,
                      che è quello che entra nella cartella e nella SDO. Le procedure si cercano solo in ICD-9.
                      <br /><span className="meta">ICD-10-CM {icd10.meta.versione?.replace('ICD-10-CM ', '')}: descrizioni in inglese; le corrispondenze sono indicative e vanno verificate.</span></div>
                  )}
                  {icd10 && query.trim() && (
                    <>
                      <div className="contatore">{trovate10.length === 0 ? 'Nessun codice ICD-10 trovato. Prova il codice, un sinonimo o il termine inglese.'
                        : `${trovate10.length} codici ICD-10${trovate10.length > M.MAX_RISULTATI ? ` (mostrati i primi ${M.MAX_RISULTATI})` : ''}`}</div>
                      {trovate10.slice(0, M.MAX_RISULTATI).map((v) => <Scheda10 key={v.c} v={v} />)}
                    </>
                  )}
                </>
              ) : !query.trim() ? (
                <>
                  <div className="messaggio">Scrivi un termine (<em>disfagia</em>, <em>SLA</em>, <em>rachicentesi</em>), un codice (<em>434.9</em>)
                    o l'intero caso in una frase: lo strumento lo spezza e propone i codici per ogni parte. Poi aggiungi i codici alla{' '}
                    <strong>Cartella</strong>, dove vengono applicati i controlli di appropriatezza.</div>
                  {preferiti.size > 0 && <h2>Preferiti</h2>}
                  {[...preferiti].map((k) => { const [t, c] = k.split(':'); return M.voceDi(sdo, t, c) }).filter(Boolean)
                    .map((v) => <Scheda key={M.chiave(v.tipo, v.c)} v={v} />)}
                </>
              ) : (
                <>
                  {testoLibero.length > 0 && (
                    <>
                      <h2>Candidati per ogni parte del testo</h2>
                      {testoLibero.map((g) => (
                        <div key={g.etichetta} className="gruppo-tl">
                          <h3>“{g.etichetta}”</h3>
                          {g.candidati.map((v) => <Candidato key={M.chiave(v.tipo, v.c)} v={v} />)}
                          {g.nota && <div className="nota">{g.nota}</div>}
                        </div>
                      ))}
                      <h2>Risultati della ricerca completa</h2>
                    </>
                  )}
                  <div className="contatore">{trovate.length === 0
                    ? (testoLibero.length ? 'Nessun codice contiene tutte le parole insieme: vedi i candidati per parte.' : 'Nessun codice trovato. Prova un sinonimo, una parola sola o il codice.')
                    : `${trovate.length} codici${trovate.length > M.MAX_RISULTATI ? ` (mostrati i primi ${M.MAX_RISULTATI})` : ''}`}</div>
                  {trovate.slice(0, M.MAX_RISULTATI).map((v) => <Scheda key={M.chiave(v.tipo, v.c)} v={v} />)}
                </>
              )}
            </div>
          )}

          {/* ===================== SCENARI ===================== */}
          {tab === 'scenari' && (
            <div>
              <input className="ricerca" type="search" value={filtroScenari} onChange={(e) => setFiltroScenari(e.target.value)}
                placeholder="Filtra gli scenari: es. ictus, SLA, epilessia…" autoComplete="off" />
              <div className="disclaimer lieve">
                Ogni scenario propone la principale tipica e una <strong>checklist di secondarie da valutare</strong>:
                si codifica solo ciò che è documentato in cartella e che ha pesato sul ricovero.
                Il badge <span className="badge cc">CC</span> indica una comorbidità/complicanza che di norma può
                spostare il DRG (indicativo: verificare con il grouper aziendale).
              </div>
              {scenari.length === 0 && <div className="messaggio">Nessuno scenario corrisponde.</div>}
              {scenari.map((s) => {
                const aperto = scenariAperti.has(s.id)
                return (
                  <div key={s.id} className="scheda scheda-scenario">
                    <div className="riga-cod cliccabile" onClick={() => setScenariAperti((xs) => {
                      const n = new Set(xs)
                      if (n.has(s.id)) n.delete(s.id); else n.add(s.id)
                      return n
                    })}>
                      <span className="badge proc">Scenario</span><strong>{s.titolo}</strong>
                      <span className="meta">{aperto ? '▲ chiudi' : '▼ apri'}</span>
                    </div>
                    {!aperto && <div className="quando">{(s.termini || []).join(' · ')}</div>}
                    {aperto && (
                      <>
                        <h2>Diagnosi principale: scegli il caso</h2>
                        {(s.principale || []).map((p) => {
                          const v = M.voceDi(sdo, 'diag', p.codice)
                          if (!v) return null
                          const attiva = cartella.principale === p.codice
                          return (
                            <div key={p.codice} className="opzione-principale">
                              <div className="op-testo"><span className="codice">{p.codice}</span> {M.frase(v.d)}<br />
                                <span className="quando">{p.quando || ''}</span></div>
                              <button disabled={attiva} onClick={() => az.principale(p.codice)}>{attiva ? 'È la principale' : 'Usa come principale'}</button>
                            </div>
                          )
                        })}
                        <h2>Secondarie da valutare</h2>
                        <div className="lista-check">
                          {(s.secondarie || []).map((x) => <VoceCheck key={x.codice} tipo="diag" x={x} nota={x.nota}
                            attiva={cartella.secondarie.indexOf(x.codice) !== -1 || cartella.principale === x.codice} />)}
                        </div>
                        <h2>Procedure tipiche</h2>
                        <div className="lista-check">
                          {(s.procedure || []).map((x) => <VoceCheck key={x.codice} tipo="proc" x={x} nota={x.quando}
                            attiva={cartella.procedure.indexOf(x.codice) !== -1} />)}
                        </div>
                        {(s.note || []).length > 0 && (
                          <div className="note-scenario"><strong>Regole di codifica</strong>
                            <ul>{s.note.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
                        )}
                        <button className="btn-largo secondario" onClick={() => vai('cartella')}>Vai alla cartella</button>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* ===================== CARTELLA ===================== */}
          {tab === 'cartella' && (
            <div>
              <div className="controlli">
                {esiti.map((e, i) => (
                  <div key={i} className={`controllo ${e.livello}`}>
                    <strong>{{ errore: 'Errore:', avviso: 'Attenzione:', info: 'Nota:' }[e.livello]}</strong>{' '}
                    {/* il testo viene dalle regole del sito e i codici sono già filtrati: nessun dato esterno */}
                    <span dangerouslySetInnerHTML={{ __html: e.html }} />
                  </div>
                ))}
                {esiti.length === 0 && cartella.principale && (
                  <div className="controllo ok">Nessun problema rilevato dalle regole incluse. Restano da verificare le linee guida aziendali.</div>
                )}
              </div>

              <div className="slot">
                <h2>Diagnosi principale</h2>
                {cartella.principale ? <RigaCartella tipo="principale" c={cartella.principale} i={0} n={1} />
                  : <div className="vuoto-slot">Nessuna principale: cercala e premi "Principale", oppure scegli uno scenario.</div>}
              </div>
              <div className="slot">
                <h2>Diagnosi secondarie <span className="meta">{cartella.secondarie.length}/{sdo.limiteDiag - 1}</span></h2>
                {cartella.secondarie.length ? cartella.secondarie.map((c, i) => <RigaCartella key={c} tipo="secondaria" c={c} i={i} n={cartella.secondarie.length} />)
                  : <div className="vuoto-slot">Nessuna secondaria.</div>}
              </div>
              <div className="slot">
                <h2>Procedure <span className="meta">{cartella.procedure.length}/{sdo.limiteProc}</span></h2>
                {cartella.procedure.length ? cartella.procedure.map((c, i) => <RigaCartella key={c} tipo="procedura" c={c} i={i} n={cartella.procedure.length} />)
                  : <div className="vuoto-slot">Nessuna procedura (la prima è la principale).</div>}
              </div>

              {paziente && (
                <div className="slot suggerimenti">
                  <h2>Dalle attività svolte</h2>
                  {daAttivita.length === 0 ? (
                    <div className="vuoto-slot">Nessuna procedura da proporre: compaiono qui quando spunti in reparto un'attività che corrisponde a una procedura (es. Rachicentesi, EEG, RM encefalo).</div>
                  ) : (
                    <>
                      <p className="meta">Proposte dalle attività spuntate di questo paziente. Aggiungi solo ciò che va davvero codificato.</p>
                      <div className="lista-check">
                        {daAttivita.map((p) => <VoceCheck key={p.voce.c} tipo="proc" x={{ codice: p.voce.c }} attiva={false}
                          nota={'Attività: ' + p.attivita.join(' · ')} />)}
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="slot suggerimenti">
                <h2>Cosa potrebbe mancare</h2>
                {!manca ? (
                  <div className="vuoto-slot">Imposta una principale: qui compariranno le secondarie e le procedure tipiche di quel ricovero.</div>
                ) : manca.scenari.length === 0 ? (
                  <div className="vuoto-slot">Nessuno scenario curato prevede <b>{cartella.principale}</b> come principale: usa la ricerca per le secondarie.</div>
                ) : (
                  <>
                    <p className="meta">Dagli scenari: {manca.scenari.map((s) => s.titolo).join(', ')}. Spunta solo ciò che è documentato.</p>
                    <h3>Secondarie da valutare</h3>
                    <div className="lista-check">
                      {manca.secondarie.map((x) => <VoceCheck key={x.codice} tipo="diag" x={x} attiva={false} nota={x.nota} />)}
                    </div>
                    <h3>Procedure da valutare</h3>
                    <div className="lista-check">
                      {manca.procedure.map((x) => <VoceCheck key={x.codice} tipo="proc" x={x} attiva={false} nota={x.quando} />)}
                    </div>
                  </>
                )}
              </div>

              <div className="slot">
                <h2>Testo da copiare nel gestionale</h2>
                <div className="output">{M.testoDoppio(sdo, cartella, equivalenze, icd10)}</div>
                <BottoneCopia etichetta="Copia con ICD-9 e ICD-10" testo={() => M.testoDoppio(sdo, cartella, equivalenze, icd10)} />
                <BottoneCopia className="secondario" etichetta="Copia solo ICD-9 con descrizioni" testo={() => M.testoEsteso(sdo, cartella)} />
                <BottoneCopia className="secondario" etichetta="Copia solo i codici ICD-9" testo={() => M.testoCompatto(cartella)} />
                <p className="meta">Nella SDO vanno i codici ICD-9-CM. L'ICD-10 accanto a ogni diagnosi è quello con cui l'hai cercata,
                  oppure il corrispondente dalle tabelle (ICD-10-CM, descrizioni in inglese): è indicativo e si può cambiare.</p>
              </div>

              <div className="slot pacchetti">
                <h2>Pacchetti salvati (sul dispositivo)</h2>
                <p className="meta">Salva una cartella tipo (es. "ictus + trombolisi") per ricaricarla la prossima volta.</p>
                <select value={pacchettoScelto} onChange={(e) => setPacchettoScelto(e.target.value)}>
                  <option value="">— scegli un pacchetto —</option>
                  {Object.keys(pacchetti).sort().map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
                <button className="btn-largo secondario" disabled={!pacchettoScelto} onClick={caricaPacchetto}>Carica pacchetto</button>
                <button className="btn-largo secondario" disabled={nCodici === 0} onClick={salvaPacchetto}>Salva cartella come pacchetto</button>
                <button className="btn-largo pericolo" disabled={!pacchettoScelto} onClick={eliminaPacchetto}>Elimina pacchetto selezionato</button>
              </div>

              <button className="btn-largo pericolo" disabled={nCodici === 0} onClick={() => {
                if (confirm('Svuotare la cartella?')) applica({ cartella: { ...M.CARTELLA_VUOTA }, msg: 'Cartella svuotata' })
              }}>Svuota cartella</button>
            </div>
          )}

          <p className="piede">
            <strong>Strumento non ufficiale.</strong> Fanno fede il manuale ICD-9-CM 2007 e le linee guida di codifica
            della Regione Puglia e della propria azienda.<br />
            Diagnosi: {sdo.diagnosi.meta.n_codici} codici ({sdo.diagnosi.meta.versione}) · Procedure: {sdo.procedure.meta.n_codici}
            {sdo.procedure.meta.completo ? '' : ' (sottoinsieme neurologico, elenco parziale)'} · scenari e regole al {sdo.scenari.meta.aggiornato_il || '?'}
            <br />ICD-10: elenco ICD-10-CM statunitense (descrizioni in inglese) con corrispondenze indicative verso l'ICD-9-CM; non è una transcodifica ufficiale.
          </p>
        </>
      )}
    </div>
  )
}
