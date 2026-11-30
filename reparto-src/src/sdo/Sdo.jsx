import { useEffect, useMemo, useRef, useState } from 'react'
import { caricaSdo } from './dati'
import * as M from './motore'

// =====================================================================
//  Codici SDO (ICD-9-CM): interfaccia.
//  Tre schede: Cerca, Scenari, Cartella. La "cartella" è l'elenco dei codici
//  in compilazione; chi apre questo componente decide dove viene salvata:
//  nella scheda di un paziente oppure nella ricerca libera.
// =====================================================================

const CHIAVE_PREF = 'sdo:preferiti', CHIAVE_PACCH = 'sdo:pacchetti'
const leggi = (k, vuoto) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? vuoto } catch { return vuoto } }
const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignora */ } }

async function copiaNegliAppunti(testo) {
  try { await navigator.clipboard.writeText(testo); return true } catch {
    const a = document.createElement('textarea')
    a.value = testo
    a.style.position = 'fixed'
    document.body.appendChild(a)
    a.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(a)
    return ok
  }
}

function BottoneCopia({ etichetta, testo, className }) {
  const [esito, setEsito] = useState(null)
  return (
    <button className={`btn-largo ${className || ''} ${esito === true ? 'copiato' : ''}`} onClick={async () => {
      setEsito(await copiaNegliAppunti(testo()))
      setTimeout(() => setEsito(null), 1500)
    }}>{esito === null ? etichetta : esito ? 'Copiato ✓' : 'Copia non riuscita'}</button>
  )
}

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

  /** applica il risultato di una funzione del motore: { cartella, msg } */
  function applica(r) {
    if (r.msg) setMsg(r.msg)
    if (r.cartella !== cartella) { setCartella(r.cartella); salva(r.cartella) }
  }
  const az = {
    principale: (c) => applica(M.impostaPrincipale(sdo, cartella, c)),
    secondaria: (c) => applica(M.aggiungiSecondaria(sdo, cartella, c)),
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
        <span className="rc-testo"><span className={`codice ${tipo === 'procedura' ? 'proc' : ''}`}>{c}</span> {M.frase(v.d)}</span>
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
      <header className="pagina-testa" ref={cima}>
        <button className="icona" onClick={chiudi} aria-label="Indietro">‹</button>
        <div className="cresce">
          <h1>Codici SDO</h1>
          <p className="grigio piccolo">{paziente ? `Cartella di ${paziente.nome}` : 'Ricerca libera · ICD-9-CM'}</p>
        </div>
      </header>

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
              <div className="filtri">
                {[['tutti', 'Tutti'], ['diag', 'Diagnosi'], ['proc', 'Procedure'], ['neuro', 'Solo neuro']].map(([k, t]) => (
                  <button key={k} className={filtro === k ? 'attivo' : ''} onClick={() => setFiltro(k)}>{t}</button>
                ))}
              </div>
              {!query.trim() ? (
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
                <div className="output">{M.testoEsteso(sdo, cartella)}</div>
                <BottoneCopia etichetta="Copia elenco con descrizioni" testo={() => M.testoEsteso(sdo, cartella)} />
                <BottoneCopia className="secondario" etichetta="Copia solo i codici" testo={() => M.testoCompatto(cartella)} />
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
          </p>
        </>
      )}
    </div>
  )
}
