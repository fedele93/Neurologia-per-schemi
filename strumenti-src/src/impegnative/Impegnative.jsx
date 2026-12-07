import { useEffect, useMemo, useRef, useState } from 'react'
import { caricaImp } from './dati'
import * as M from './motore'
import { BottoneCopia, TestataPagina } from '../strumenti/comuni'

// =====================================================================
//  Impegnative e codici prestazioni – Puglia: interfaccia.
//  Due schede: Cerca (prestazioni e percorsi del catalogo regionale) e
//  Lista (le prestazioni scelte, con il testo pronto per l'impegnativa).
//  Chi apre questo componente decide dove sta la lista: nella scheda di
//  un paziente oppure nella ricerca libera.
// =====================================================================

/**
 * @param paziente       paziente a cui appartiene la lista (assente = ricerca libera)
 * @param listaIniziale  { voci: [codici numerici], quesito }
 * @param salva          chiamata a ogni modifica con la lista nuova
 * @param scegli         se presente, la schermata serve a SCEGLIERE una prestazione (es. da una
 *                       consulenza): ogni scheda mostra "Usa questa" e chiama scegli(prestazione)
 */
export default function Impegnative({ paziente, listaIniziale, salva, scegli, chiudi }) {
  const [imp, setImp] = useState(null)
  const [erroreDati, setErroreDati] = useState(null)
  const [tab, setTab] = useState(paziente && listaIniziale?.voci?.length ? 'lista' : 'cerca')
  const [query, setQuery] = useState('')
  const [filtri, setFiltri] = useState(M.FILTRI_VUOTI)
  const [lista, setLista] = useState(M.LISTA_VUOTA)
  const [msg, setMsg] = useState('')
  const cima = useRef()

  useEffect(() => {
    let vivo = true
    caricaImp().then((x) => {
      if (!vivo) return
      setImp(x)
      setLista(M.pulisciLista(x, listaIniziale)) // scarta codici non più nel catalogo
    }).catch((e) => vivo && setErroreDati(e))
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function applica(r) {
    if (r.msg) setMsg(r.msg)
    if (r.lista !== lista) { setLista(r.lista); salva?.(r.lista) }
  }
  const vai = (nome) => { setTab(nome); setMsg(''); cima.current?.scrollIntoView() }

  const trovate = useMemo(() => (imp ? M.cerca(imp, query, filtri) : []), [imp, query, filtri])
  const percorsiTrovati = useMemo(() => (imp && query.trim() ? M.cercaPercorsi(imp, query, filtri) : []), [imp, query, filtri])
  const inizio = !query.trim() && M.senzaFiltri(filtri) // nessuna ricerca: mostro i percorsi frequenti, non l'intero catalogo
  const disciplina = imp?.menuDiscipline.find((d) => d.nome === filtri.disciplina)
  const scelte = imp ? M.prestazioniDi(imp, lista) : []

  // ------------------------------------------------------------ pezzi
  const Prestazione = ({ voce }) => {
    const p = voce.p
    const dove = M.doveEseguire(imp, p)
    const inLista = lista.voci.indexOf(p.codice_regionale_num) !== -1
    return (
      <div className="scheda">
        <span className={`badge ${p.tipo}`}>{M.ETICHETTE_TIPO[p.tipo]}</span>
        {inLista && <span className="badge in-cartella">Nella lista</span>}
        <h2 className="titolo-prestazione">{p.denominazione_estesa}</h2>
        <div className="codici">
          Codice regionale: <b>{p.codice_regionale_alfa}</b><br />
          Codice numerico: <b>{p.codice_regionale_num}</b><br />
          Nomenclatore: <b>{p.codice_nomenclatore}</b> – {p.denominazione_nomenclatore}
          {voce.disciplina && <><br />Disciplina: {voce.disciplina}{voce.sottocategoria ? ` › ${voce.sottocategoria}` : ''}</>}
        </div>
        {voce.note.map((n, i) => <div key={i} className="nota">{n}</div>)}
        {scegli ? (
          <button className="btn-largo" onClick={() => scegli(p)}>Usa questa</button>
        ) : (
          <>
            <button className="btn-largo" disabled={inLista} onClick={() => applica(M.aggiungi(lista, p.codice_regionale_num))}>
              {inLista ? 'Già nella lista' : '+ Aggiungi alla lista'}</button>
            <BottoneCopia className="secondario" etichetta="Copia per impegnativa" testo={() => M.testoImpegnativa(p)} />
          </>
        )}
        <div className="dove">
          <h3>Dove eseguirla</h3>
          {dove.length ? dove.map((s, i) => (
            <div key={i} className="struttura"><strong>{s.presidio}</strong> – {s.citta} ({s.asl})<br />
              Prenotazione: {s.prenotazione}{s.note && <><br />{s.note}</>}<br /><small>verificato il {s.verificato_il}</small></div>
          )) : <div className="vuoto-slot">Nessuna struttura ancora censita per questa prestazione.</div>}
        </div>
      </div>
    )
  }
  const Percorso = ({ voce }) => {
    const pc = voce.pc
    const tutteInLista = voce.prestazioni.every((p) => lista.voci.indexOf(p.codice_regionale_num) !== -1)
    return (
      <div className="scheda scheda-scenario">
        <span className="badge proc">Percorso</span>
        <h2 className="titolo-prestazione">{pc.titolo}</h2>
        <div className="quando">{pc.quando || ''}</div>
        {voce.prestazioni.map((p) => (
          <div key={p.codice_regionale_num} className="prestazione-riga">{p.denominazione_estesa}<br />
            cod. <b>{p.codice_regionale_alfa}</b> · num. <b>{p.codice_regionale_num}</b></div>
        ))}
        {pc.nota && <div className="nota">{pc.nota}</div>}
        {!scegli && (
          <>
            <button className="btn-largo" disabled={tutteInLista} onClick={() => applica(M.aggiungi(lista, voce.prestazioni.map((p) => p.codice_regionale_num)))}>
              {tutteInLista ? 'Già nella lista' : '+ Aggiungi tutto alla lista'}</button>
            <BottoneCopia className="secondario" etichetta="Copia elenco per impegnativa" testo={() => M.testoImpegnativaPercorso(voce)} />
          </>
        )}
        {imp.percorsi.meta?.prenotazione && <div className="meta">{imp.percorsi.meta.prenotazione}</div>}
      </div>
    )
  }

  // ------------------------------------------------------------ schermata
  const meta = imp ? [
    imp.catalogo.meta?.generato_il && `Catalogo generato il ${imp.catalogo.meta.generato_il} (${imp.catalogo.meta.n_prestazioni} prestazioni)`,
    imp.sinonimi.meta?.aggiornato_il && `sinonimi al ${imp.sinonimi.meta.aggiornato_il}`,
    imp.strutture.meta?.aggiornato_il && `strutture al ${imp.strutture.meta.aggiornato_il}`,
    imp.percorsi.meta?.aggiornato_il && `percorsi al ${imp.percorsi.meta.aggiornato_il}`,
  ].filter(Boolean).join(' · ') : ''

  return (
    // la classe "sdo" dà gli stili comuni a tutti gli strumenti (schede, pulsanti, filtri)
    <div className="pagina sdo impegnative">
      <TestataPagina rif={cima} titolo={scegli ? 'Scegli la prestazione' : 'Impegnative'} chiudi={chiudi}
        sotto={scegli ? 'Catalogo regionale Puglia' : paziente ? `Prestazioni per ${paziente.nome}` : 'Ricerca libera · catalogo Puglia'} />

      {erroreDati && (
        <div className="messaggio errore"><strong>Impossibile caricare il catalogo.</strong><br />
          Alla prima apertura serve la rete (o l'app Android, che lo contiene già).<br />
          <small>Dettaglio: {erroreDati.message}</small></div>
      )}
      {!imp && !erroreDati && <p className="vuoto">Caricamento del catalogo…</p>}

      {imp && (
        <>
          {!scegli && (
            <div className="tab-bar">
              <button className={tab === 'cerca' ? 'attivo' : ''} onClick={() => vai('cerca')}>Cerca</button>
              <button className={tab === 'lista' ? 'attivo' : ''} onClick={() => vai('lista')}>
                Lista {lista.voci.length > 0 && <span className="conta">{lista.voci.length}</span>}
              </button>
            </div>
          )}
          {msg && <div className="contatore" role="status">{msg}</div>}

          {/* ===================== CERCA ===================== */}
          {(tab === 'cerca' || scegli) && (
            <div>
              <input className="ricerca" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setMsg('') }}
                placeholder="Cerca: es. sonno, OSAS, 89.13…" autoComplete="off" autoCapitalize="off" />
              <div className="selettori">
                <select aria-label="Disciplina" value={filtri.disciplina}
                  onChange={(e) => setFiltri({ ...filtri, disciplina: e.target.value, sottocategoria: '' })}>
                  <option value="">Tutte le discipline</option>
                  {imp.menuDiscipline.map((d) => <option key={d.nome} value={d.nome}>{d.nome} ({d.n})</option>)}
                </select>
                <select aria-label="Sottocategoria" value={filtri.sottocategoria} disabled={!disciplina?.sottocategorie.length}
                  onChange={(e) => setFiltri({ ...filtri, sottocategoria: e.target.value })}>
                  <option value="">Tutte le categorie</option>
                  {(disciplina?.sottocategorie || []).map((s) => <option key={s.nome} value={s.nome}>{s.nome} ({s.n})</option>)}
                </select>
              </div>
              <div className="filtri">
                {[['tutte', 'Tutte'], ['prima_visita', 'Prime visite'], ['controllo', 'Controlli'], ['esame_o_altro', 'Esami']].map(([k, t]) => (
                  <button key={k} className={filtri.tipo === k ? 'attivo' : ''} onClick={() => setFiltri({ ...filtri, tipo: k })}>{t}</button>
                ))}
              </div>
              {inizio ? (
                <>
                  <div className="messaggio">Digita un termine clinico (es. <em>sonno</em>, <em>OSAS</em>), una denominazione o un codice. Oppure usa i filtri qui sopra.</div>
                  {!scegli && imp.indicePercorsi.length > 0 && <h2>Percorsi frequenti</h2>}
                  {!scegli && imp.indicePercorsi.map((v) => <Percorso key={v.pc.id} voce={v} />)}
                </>
              ) : (
                <>
                  <div className="contatore">{trovate.length === 0 && percorsiTrovati.length === 0 ? 'Nessuna prestazione trovata.'
                    : `${percorsiTrovati.length ? percorsiTrovati.length + ' percorsi e ' : ''}${trovate.length} prestazioni trovate${trovate.length > M.MAX_RISULTATI ? ` (mostrate le prime ${M.MAX_RISULTATI})` : ''}`}</div>
                  {!scegli && percorsiTrovati.map((v) => <Percorso key={v.pc.id} voce={v} />)}
                  {trovate.slice(0, M.MAX_RISULTATI).map((v) => <Prestazione key={v.p.codice_regionale_num} voce={v} />)}
                </>
              )}
            </div>
          )}

          {/* ===================== LISTA ===================== */}
          {tab === 'lista' && !scegli && (
            <div>
              <div className="slot">
                <h2>Prestazioni da richiedere <span className="meta">{scelte.length}</span></h2>
                {scelte.length === 0 && <div className="vuoto-slot">Lista vuota: cerca una prestazione o un percorso e premi "Aggiungi alla lista".</div>}
                {scelte.map((p, i) => (
                  <div key={p.codice_regionale_num} className="riga-cartella">
                    <span className="pos">{i + 1}</span>
                    <span className="rc-testo">{p.denominazione_estesa}<br /><span className="meta">cod. {p.codice_regionale_alfa} · num. {p.codice_regionale_num}</span></span>
                    <span className="rc-azioni"><button className="x" aria-label="Togli" onClick={() => applica(M.togli(lista, p.codice_regionale_num))}>✕</button></span>
                  </div>
                ))}
                {scelte.length > M.MAX_PER_IMPEGNATIVA && (
                  <div className="controllo avviso">Più di {M.MAX_PER_IMPEGNATIVA} prestazioni: su una stessa impegnativa ne stanno al massimo {M.MAX_PER_IMPEGNATIVA}, e solo della stessa branca. Serviranno più impegnative.</div>
                )}
              </div>
              <div className="slot">
                <h2>Quesito diagnostico</h2>
                <input className="ricerca" value={lista.quesito} placeholder="es. sospetta malattia demielinizzante"
                  onChange={(e) => { const l = { ...lista, quesito: e.target.value }; setLista(l); salva?.(l) }} />
              </div>
              <div className="slot">
                <h2>Testo per l'impegnativa</h2>
                <div className="output">{M.testoLista(imp, lista) || '—'}</div>
                <BottoneCopia etichetta="Copia elenco per impegnativa" disabled={!scelte.length} testo={() => M.testoLista(imp, lista)} />
              </div>
              <button className="btn-largo pericolo" disabled={!scelte.length && !lista.quesito} onClick={() => {
                if (confirm('Svuotare la lista?')) applica({ lista: { ...M.LISTA_VUOTA }, msg: 'Lista svuotata' })
              }}>Svuota lista</button>
            </div>
          )}

          <p className="piede">
            <strong>Strumento non ufficiale.</strong> Fanno fede il Catalogo Regionale della Puglia e il CUP: verificare sempre
            codice e dicitura prima di richiedere l'impegnativa.<br />{meta}
          </p>
        </>
      )}
    </div>
  )
}
