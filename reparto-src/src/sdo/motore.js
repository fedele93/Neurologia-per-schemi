// =====================================================================
//  Motore dei codici SDO (ICD-9-CM): ricerca, cartella, controlli.
//
//  È la logica dello strumento "Codici SDO" del sito, portata qui SENZA
//  cambiarne le regole e separata dall'interfaccia: sono funzioni "pure",
//  cioè ricevono i dati e restituiscono un risultato, senza toccare lo
//  schermo. Così la stessa cartella può appartenere a un paziente oppure
//  alla ricerca libera.
//
//  Dati (cartella data/ del sito): icd9cm_diagnosi.json, icd9cm_procedure.json,
//  sdo_sinonimi.json, sdo_scenari.json, sdo_regole.json.
// =====================================================================

export const CARTELLA_VUOTA = Object.freeze({ principale: null, secondarie: [], procedure: [] })
export const MAX_RISULTATI = 50

// ---------- utilità ----------
export function normalizza(testo) {
  return (testo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}
export function escapeHtml(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
const perRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** il termine compare nel testo come parola intera (non dentro un'altra parola)? */
const parolaIntera = (termine, testo) => new RegExp('(^|[^a-z0-9])' + perRegExp(termine) + '([^a-z0-9]|$)').test(testo)

const SIGLE = new Set(['SAI', 'HIV', 'AIDS', 'RLS', 'DNA', 'RNA', 'CMV', 'EBV', 'HPV', 'VZV', 'SNC', 'NAS', 'NCA', 'ECG', 'EEG', 'RM', 'TC', 'CPAP', 'IPPB', 'PEG', 'TBC', 'MAV', 'LES', 'B', 'C', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'])
/** le descrizioni sono in MAIUSCOLO: le rendo leggibili preservando le sigle note */
export function frase(desc) {
  const parole = String(desc || '').split(' ').map((p) => {
    const pulita = p.replace(/[^A-ZÀ-Ü]/g, '')
    return SIGLE.has(pulita) ? p : p.toLowerCase()
  })
  const s = parole.join(' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
export const chiave = (tipo, c) => tipo + ':' + c

function isNeuro(v) {
  if (v.tipo === 'proc') return true
  if (v.cap === 5) return true                              // sistema nervoso e organi di senso
  const n = parseInt(v.c, 10)
  return v.cap === 6 && n >= 430 && n <= 438                // cerebrovascolare
}

// ---------- indice ----------
/** dai 5 file di dati costruisce l'oggetto "sdo" usato da tutte le altre funzioni */
export function creaSdo({ diagnosi, procedure, sinonimi, scenari, regole }) {
  sinonimi = sinonimi || { voci: [] }
  scenari = scenari || { meta: {}, scenari: [] }
  regole = regole || { meta: {}, regole: [] }
  // sinonimi: codice -> [termini], codice -> [note]
  const termPer = {}, notePer = {}
  for (const voce of (sinonimi.voci || [])) {
    const tutti = (voce.diagnosi || []).map((c) => 'diag:' + c).concat((voce.procedure || []).map((c) => 'proc:' + c))
    for (const k of tutti) {
      (termPer[k] = termPer[k] || []).push(...(voce.termini || []))
      if (voce.nota) (notePer[k] = notePer[k] || []).push(voce.nota)
    }
  }
  const indice = [], perCodice = {}
  for (const d of diagnosi.codici) {
    const k = 'diag:' + d.c
    const v = { c: d.c, d: d.d, tipo: 'diag', cap: d.cap, t: d.t, v: !!d.v, e: !!d.e, figli: d.figli || 0,
      s: termPer[k] || [], note: notePer[k] || [] }
    v.neuro = isNeuro(v)
    v.testo = normalizza(d.c + ' ' + d.d + ' ' + v.s.join(' '))
    indice.push(v); perCodice[k] = v
  }
  for (const p of procedure.procedure) {
    const k = 'proc:' + p.c
    const v = { c: p.c, d: p.d, tipo: 'proc', t: p.t !== false, g: p.g || '', n: p.n || '',
      s: (p.s || []).concat(termPer[k] || []), note: (notePer[k] || []).slice(),
      // solo i nomi della procedura, senza i nomi di malattia che la richiamano (es. "ESA" → clipping)
      nomi: [p.d.replace(/\(.*?\)/g, ' ')].concat(p.s || []),
      // parole che, se presenti nell'attività, impediscono di proporre questo codice (campo "x" dei dati)
      escludi: (p.x || []).map(normalizza) }
    if (p.n) v.note.unshift(p.n)
    v.neuro = true
    v.testo = normalizza(p.c + ' ' + p.d + ' ' + v.s.join(' ') + ' ' + v.g)
    indice.push(v); perCodice[k] = v
  }
  return {
    diagnosi, procedure, sinonimi, scenari, regole, indice, perCodice,
    limiteDiag: (regole.meta && regole.meta.max_diagnosi) || 6,
    limiteProc: (regole.meta && regole.meta.max_procedure) || 6,
  }
}
export const voceDi = (sdo, tipo, c) => sdo.perCodice[chiave(tipo, c)] || null

// ---------- ricerca ----------
function passaFiltro(v, filtro) {
  if (filtro === 'diag' && v.tipo !== 'diag') return false
  if (filtro === 'proc' && v.tipo !== 'proc') return false
  if (filtro === 'neuro' && !v.neuro) return false
  return true
}
export function cerca(sdo, query, filtro = 'tutti') {
  const q = normalizza(query).trim()
  const tokens = q.split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  const eCodice = /^[0-9ve][0-9.]*$/i.test(q)
  const out = []
  for (const v of sdo.indice) {
    if (!passaFiltro(v, filtro)) continue
    let punteggio = 0
    if (eCodice) {
      if (v.c.toLowerCase().startsWith(q)) punteggio = 100 - (v.c.length - q.length)
      else continue
    } else {
      if (!tokens.every((t) => v.testo.indexOf(t) !== -1)) continue
      punteggio = 10
      const sn = v.s.map(normalizza)
      if (sn.some((s) => s === q)) punteggio += 60
      else if (sn.some((s) => s.indexOf(q) !== -1 || q.indexOf(s) !== -1)) punteggio += 25
      const dn = normalizza(v.d)
      if (dn === q) punteggio += 40
      else if (dn.startsWith(q)) punteggio += 15
      if (dn.indexOf(q) !== -1) punteggio += 5
      if (v.neuro) punteggio += 3
      if (v.note.length) punteggio += 2
      punteggio -= Math.max(0, v.d.length - 60) / 40          // descrizioni chilometriche in fondo
    }
    if (!v.t) punteggio -= 8                                  // non codificabile: dopo i terminali
    out.push({ v, p: punteggio })
  }
  out.sort((a, b) => b.p - a.p || a.v.c.localeCompare(b.v.c))
  return out.map((x) => x.v)
}

/* Testo libero → candidati. Una frase ("ictus ischemico con disfagia e FA") viene
   spezzata in frammenti e per ciascuno si propongono i migliori candidati. In più si
   scorre il dizionario dei sinonimi sull'intero testo: le sigle corte (≤ 4 lettere)
   devono comparire come parola intera, per non far scattare "FA" dentro "fatica". */
export function analizzaTestoLibero(sdo, testo) {
  const n = normalizza(testo)
  const frammenti = n.split(/[,;.\n+]|\s+e\s+|\s+ed\s+|\s+con\s+|\s+in\s+|\s+da\s+|\s+per\s+|\s+nota\s+|\s+noto\s+/)
    .map((f) => f.trim()).filter((f) => f.length >= 3)
  const gruppi = [], visti = new Set()
  for (const voce of (sdo.sinonimi.voci || [])) {
    let termine = null
    for (const t of (voce.termini || [])) {
      const tn = normalizza(t)
      const ok = tn.length <= 4 ? parolaIntera(tn, n) : n.indexOf(tn) !== -1
      if (ok) { termine = t; break }
    }
    if (!termine) continue
    const cand = (voce.diagnosi || []).map((c) => voceDi(sdo, 'diag', c))
      .concat((voce.procedure || []).map((c) => voceDi(sdo, 'proc', c))).filter(Boolean)
    if (!cand.length) continue
    const k = 's:' + termine
    if (visti.has(k)) continue
    visti.add(k)
    gruppi.push({ etichetta: termine, candidati: cand.slice(0, 6), nota: voce.nota || null })
  }
  for (const f of frammenti) {
    // salto il frammento se un sinonimo già trovato lo copre (come parola intera)
    if (gruppi.some((g) => parolaIntera(normalizza(g.etichetta), f))) continue
    const r = cerca(sdo, f).filter((v) => v.t).slice(0, 4)
    if (r.length) gruppi.push({ etichetta: f, candidati: r, nota: null })
  }
  return gruppi
}

// ---------- cartella ----------
// Ogni funzione restituisce { cartella, msg }: la cartella nuova (quella ricevuta non viene
// modificata) e il messaggio da mostrare. Se nulla cambia, "cartella" è la stessa di prima.
export function pulisciCartella(sdo, c) {
  const x = c && typeof c === 'object' ? c : {}
  const pulita = {
    principale: x.principale && voceDi(sdo, 'diag', x.principale) ? x.principale : null,
    secondarie: (x.secondarie || []).filter((k) => voceDi(sdo, 'diag', k)),
    procedure: (x.procedure || []).filter((k) => voceDi(sdo, 'proc', k)),
  }
  // ICD-10 scelto per ciascuna diagnosi: tengo solo quelli di diagnosi ancora in cartella
  const diag = [pulita.principale].concat(pulita.secondarie)
  const icd10 = Object.fromEntries(Object.entries(x.icd10 || {}).filter(([k, v]) => diag.indexOf(k) !== -1 && typeof v === 'string'))
  if (Object.keys(icd10).length) pulita.icd10 = icd10
  return pulita
}
export const contaCodici = (c) => (c?.principale ? 1 : 0) + (c?.secondarie?.length || 0) + (c?.procedure?.length || 0)

export function statoInCartella(cartella, v) {
  if (v.tipo === 'diag') {
    if (cartella.principale === v.c) return 'principale'
    if (cartella.secondarie.indexOf(v.c) !== -1) return 'secondaria'
  } else if (cartella.procedure.indexOf(v.c) !== -1) return 'procedura'
  return null
}
export function impostaPrincipale(sdo, cartella, c) {
  const v = voceDi(sdo, 'diag', c)
  if (!v || !v.t) return { cartella, msg: '' }
  let secondarie = cartella.secondarie.slice()
  if (cartella.principale && cartella.principale !== c) {
    // la vecchia principale scende tra le secondarie (se c'è posto)
    if (secondarie.indexOf(cartella.principale) === -1 && secondarie.length < sdo.limiteDiag - 1)
      secondarie.unshift(cartella.principale)
  }
  secondarie = secondarie.filter((x) => x !== c)
  return { cartella: { ...cartella, principale: c, secondarie }, msg: c + ' impostata come principale' }
}
export function aggiungiSecondaria(sdo, cartella, c) {
  const v = voceDi(sdo, 'diag', c)
  if (!v || !v.t) return { cartella, msg: '' }
  if (cartella.principale === c) return { cartella, msg: c + ' è già la principale' }
  if (cartella.secondarie.indexOf(c) !== -1) return { cartella, msg: c + ' è già tra le secondarie' }
  if (cartella.secondarie.length >= sdo.limiteDiag - 1) return { cartella, msg: 'Limite raggiunto: ' + (sdo.limiteDiag - 1) + ' secondarie' }
  return { cartella: { ...cartella, secondarie: cartella.secondarie.concat(c) }, msg: c + ' aggiunta alle secondarie' }
}
export function aggiungiProcedura(sdo, cartella, c) {
  const v = voceDi(sdo, 'proc', c)
  if (!v) return { cartella, msg: '' }
  if (cartella.procedure.indexOf(c) !== -1) return { cartella, msg: c + ' è già tra le procedure' }
  if (cartella.procedure.length >= sdo.limiteProc) return { cartella, msg: 'Limite raggiunto: ' + sdo.limiteProc + ' procedure' }
  return { cartella: { ...cartella, procedure: cartella.procedure.concat(c) }, msg: c + ' aggiunta alle procedure' }
}
export function rimuovi(cartella, tipo, c) {
  let nuova
  if (tipo === 'principale') nuova = { ...cartella, principale: null }
  else if (tipo === 'secondaria') nuova = { ...cartella, secondarie: cartella.secondarie.filter((x) => x !== c) }
  else nuova = { ...cartella, procedure: cartella.procedure.filter((x) => x !== c) }
  return { cartella: nuova, msg: c + ' rimosso' }
}
export function sposta(cartella, tipo, c, delta) {
  const campo = tipo === 'secondaria' ? 'secondarie' : 'procedure'
  const arr = cartella[campo].slice()
  const i = arr.indexOf(c), j = i + delta
  if (i < 0 || j < 0 || j >= arr.length) return { cartella, msg: '' }
  arr.splice(i, 1); arr.splice(j, 0, c)
  return { cartella: { ...cartella, [campo]: arr }, msg: '' }
}

/* ---------- controlli di appropriatezza ----------
   Due famiglie: (a) controlli strutturali fissi (codice non terminale, duplicati);
   (b) regole dichiarative da data/sdo_regole.json, dove i codici sono prefissi
   ("434." = tutti i 434.xx, "438" = tutti i 438.x).
   Ogni esito è { livello: 'errore' | 'avviso' | 'info', html }. */
const matchPrefissi = (codice, prefissi) => (prefissi || []).some((p) => codice.startsWith(p))
export function controlla(sdo, cartella) {
  const esiti = []
  const diagTutte = (cartella.principale ? [cartella.principale] : []).concat(cartella.secondarie)
  const tutti = diagTutte.concat(cartella.procedure)
  const posizione = {}
  diagTutte.forEach((c, i) => { posizione[c] = i })
  cartella.procedure.forEach((c, i) => { posizione[c] = 100 + i })

  if (!cartella.principale && (cartella.secondarie.length || cartella.procedure.length))
    esiti.push({ livello: 'errore', html: 'Manca la diagnosi principale: è la condizione che ha motivato il ricovero (non la più grave).' })
  for (const c of diagTutte) { const v = voceDi(sdo, 'diag', c); if (v && !v.t) esiti.push({ livello: 'errore', html: '<b>' + c + '</b> non è codificabile: serve il sotto-codice (4ª/5ª cifra).' }) }
  for (const c of cartella.procedure) { const v = voceDi(sdo, 'proc', c); if (v && !v.t) esiti.push({ livello: 'errore', html: '<b>' + c + '</b> non è codificabile: serve il sotto-codice.' }) }
  const visti = new Set()
  for (const c of diagTutte) { if (visti.has(c)) esiti.push({ livello: 'errore', html: '<b>' + c + '</b> compare due volte.' }); visti.add(c) }

  for (const r of (sdo.regole.regole || [])) {
    const presenti = tutti.filter((c) => matchPrefissi(c, r.codici))
    if (!presenti.length) continue
    const presentiB = tutti.filter((c) => matchPrefissi(c, r.codici_b))
    const lista = '<b>' + presenti.join(', ') + '</b>'
    const p = cartella.principale
    switch (r.tipo) {
      case 'mai_principale':
        if (p && matchPrefissi(p, r.codici)) esiti.push({ livello: r.livello, html: '<b>' + p + '</b> in principale. ' + escapeHtml(r.messaggio) })
        break
      case 'principale_avviso':
        if (p && matchPrefissi(p, r.codici) && !matchPrefissi(p, r.eccezioni))
          esiti.push({ livello: r.livello, html: '<b>' + p + '</b> in principale. ' + escapeHtml(r.messaggio) })
        break
      case 'sintomo_principale':
        if (p && matchPrefissi(p, r.codici) && cartella.secondarie.length)
          esiti.push({ livello: r.livello, html: '<b>' + p + '</b> in principale. ' + escapeHtml(r.messaggio) })
        break
      case 'incompatibili':
        if (presentiB.length) esiti.push({ livello: r.livello, html: lista + ' insieme a <b>' + presentiB.join(', ') + '</b>. ' + escapeHtml(r.messaggio) })
        break
      case 'richiede':
        if (!presentiB.length) esiti.push({ livello: r.livello, html: lista + ': ' + escapeHtml(r.messaggio) })
        else if (r.prima) {
          const minA = Math.min(...presenti.map((c) => posizione[c])), minB = Math.min(...presentiB.map((c) => posizione[c]))
          if (minB > minA) esiti.push({ livello: r.livello, html: lista + ' compare prima di <b>' + presentiB.join(', ') + '</b>: l\'ordine è sbagliato. ' + escapeHtml(r.messaggio) })
        }
        break
      case 'suggerisce':
        if (!presentiB.length) esiti.push({ livello: 'info', html: lista + ': ' + escapeHtml(r.messaggio) })
        break
      case 'nota_codice':
        esiti.push({ livello: 'info', html: lista + ': ' + escapeHtml(r.messaggio) })
        break
    }
  }
  const ordine = { errore: 0, avviso: 1, info: 2 }
  esiti.sort((a, b) => ordine[a.livello] - ordine[b.livello])
  return esiti
}

/* ---------- ragionamento inverso ----------
   Data la principale, cerco gli scenari che la prevedono e propongo le secondarie
   (prima quelle CC) e le procedure non ancora in cartella. */
export function cosaManca(sdo, cartella) {
  const p = cartella.principale
  if (!p) return null
  const pertinenti = (sdo.scenari.scenari || []).filter((s) => (s.principale || []).some((x) => x.codice === p))
  const sec = {}, proc = {}
  for (const s of pertinenti) {
    for (const x of (s.secondarie || [])) if (cartella.secondarie.indexOf(x.codice) === -1 && x.codice !== p) sec[x.codice] = sec[x.codice] || x
    for (const x of (s.procedure || [])) if (cartella.procedure.indexOf(x.codice) === -1) proc[x.codice] = proc[x.codice] || x
  }
  return {
    scenari: pertinenti,
    secondarie: Object.values(sec).sort((a, b) => (b.cc ? 1 : 0) - (a.cc ? 1 : 0)).filter((x) => voceDi(sdo, 'diag', x.codice)),
    procedure: Object.values(proc).filter((x) => voceDi(sdo, 'proc', x.codice)),
  }
}

/* ---------- dalle attività svolte alle procedure ----------
   Per ogni attività del paziente cerco le procedure il cui nome o i cui sinonimi
   compaiono nel testo dell'attività ("Rachicentesi" → 03.31, "RM encefalo" → 88.91).
   Usa gli stessi sinonimi della ricerca; i termini corti valgono solo come parola intera.
   È una PROPOSTA: decide sempre chi codifica. */
export function procedureDaAttivita(sdo, attivita, cartella) {
  const proposte = new Map()                                 // codice -> { voce, attivita: [testi] }
  const procedure = sdo.indice.filter((v) => v.tipo === 'proc' && v.t)
  for (const a of attivita) {
    const testo = normalizza(a.testo)
    if (testo.length < 2) continue
    let migliore = null                                      // la procedura con il termine più lungo vince
    for (const v of procedure) {
      if (v.escludi.some((x) => parolaIntera(x, testo))) continue
      for (const t of v.nomi) {
        const tn = normalizza(t).replace(/\s+/g, ' ').trim()
        if (tn.length < 2 || !parolaIntera(tn, testo)) continue
        if (!migliore || tn.length > migliore.peso) migliore = { v, peso: tn.length }
      }
    }
    if (!migliore || cartella.procedure.indexOf(migliore.v.c) !== -1) continue
    const p = proposte.get(migliore.v.c) || { voce: migliore.v, attivita: [] }
    if (p.attivita.indexOf(a.testo) === -1) p.attivita.push(a.testo)
    proposte.set(migliore.v.c, p)
  }
  return Array.from(proposte.values())
}

// ---------- testo da copiare ----------
export function testoEsteso(sdo, cartella) {
  const riga = (t, c) => { const v = voceDi(sdo, t, c); return c + ' – ' + (v ? frase(v.d) : '?') }
  const parti = []
  parti.push('DIAGNOSI PRINCIPALE: ' + (cartella.principale ? riga('diag', cartella.principale) : '—'))
  parti.push('DIAGNOSI SECONDARIE:' + (cartella.secondarie.length ? '\n' + cartella.secondarie.map((c, i) => '  ' + (i + 1) + '. ' + riga('diag', c)).join('\n') : ' —'))
  parti.push('PROCEDURE:' + (cartella.procedure.length ? '\n' + cartella.procedure.map((c, i) => '  ' + (i === 0 ? 'P' : i) + '. ' + riga('proc', c)).join('\n') : ' —'))
  return parti.join('\n')
}
export function testoCompatto(cartella) {
  return 'Dx: ' + [cartella.principale].concat(cartella.secondarie).filter(Boolean).join('; ') + ' | Proc: ' + cartella.procedure.join('; ')
}

// =====================================================================
//  ICD-10
//  La SDO si compila in ICD-9-CM, ma si può CERCARE in ICD-10 e vedere
//  l'ICD-10 accanto a ogni diagnosi della cartella. Dati da data/icd10cm.json
//  e data/icd9_a_icd10.json (vedi pipeline/parse_icd10.py): ICD-10-CM con
//  descrizioni in inglese e corrispondenze ufficiali (GEM) riportate
//  all'ICD-9-CM italiano. Le corrispondenze sono suggerimenti da verificare.
// =====================================================================

/** indice per la ricerca in ICD-10: ogni voce conosce i propri codici ICD-9 (voci dell'indice ICD-9) */
export function creaIcd10(sdo, dati) {
  const perCodice = {}
  const indice = dati.codici.map(([c, d, i9, segnali]) => {
    const voci9 = i9.map((k) => voceDi(sdo, 'diag', k)).filter(Boolean)
    const v = {
      c, d, i9: voci9,
      approssimata: segnali.includes('a'),   // il concetto non coincide del tutto: verificare
      combinazione: segnali.includes('k'),   // in ICD-9 servono più codici insieme
      neuro: voci9.some((x) => x.neuro),
      chiave: c.replace('.', '').toLowerCase(),
      // si cerca nel codice, nella descrizione inglese e, per trovarlo anche in italiano,
      // nelle descrizioni e nei sinonimi dei codici ICD-9 corrispondenti
      testo: normalizza(c + ' ' + d + ' ' + voci9.map((x) => x.d + ' ' + x.s.join(' ')).join(' ')),
    }
    perCodice[c] = v
    return v
  })
  return { meta: dati.meta, indice, perCodice }
}

/** un codice ICD-10 inizia con una lettera seguita da una cifra: "G35", "i63.9", "g4" */
const sembraCodice10 = (q) => /^[a-z][0-9][0-9a-z.]*$/.test(q)

export function cercaIcd10(icd10, query, soloNeuro = false) {
  const q = normalizza(query).trim()
  const tokens = q.split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  const eCodice = tokens.length === 1 && sembraCodice10(q)
  const prefisso = q.replace(/\./g, '')
  const out = []
  for (const v of icd10.indice) {
    if (soloNeuro && !v.neuro) continue
    let punteggio = 0
    if (eCodice) {
      if (!v.chiave.startsWith(prefisso)) continue
      punteggio = 100 - (v.chiave.length - prefisso.length)
    } else {
      if (!tokens.every((t) => v.testo.indexOf(t) !== -1)) continue
      punteggio = 10
      const dn = normalizza(v.d)
      if (dn === q) punteggio += 40
      else if (dn.startsWith(q)) punteggio += 15
      if (dn.indexOf(q) !== -1) punteggio += 5
      for (const x of v.i9) {
        const sn = x.s.map(normalizza)
        if (sn.some((s) => s === q)) { punteggio += 60; break }
        if (normalizza(x.d) === q) { punteggio += 40; break }
        if (sn.some((s) => s.indexOf(q) !== -1 || q.indexOf(s) !== -1) || normalizza(x.d).startsWith(q)) { punteggio += 20; break }
      }
      if (v.neuro) punteggio += 3
      punteggio -= Math.max(0, v.d.length - 60) / 40
      punteggio -= Math.max(0, v.chiave.length - 4)          // prima i codici più generici
    }
    if (!v.i9.length) punteggio -= 8                          // senza corrispondenza ICD-9: in fondo
    out.push({ v, p: punteggio })
  }
  out.sort((a, b) => b.p - a.p || a.v.c.localeCompare(b.v.c))
  return out.map((x) => x.v)
}

/**
 * ICD-10 da mostrare accanto a una diagnosi ICD-9 della cartella.
 * - "scelto": quello con cui la diagnosi è stata cercata (o scelto a mano), altrimenti il primo delle alternative;
 * - "alternative": i codici ICD-10 che corrispondono a quell'ICD-9 (dal più diretto al più specifico).
 * equivalenze = contenuto di data/icd9_a_icd10.json (può mancare: allora resta solo l'eventuale scelto).
 */
export function icd10Per(cartella, equivalenze, c9) {
  const alternative = (equivalenze?.mappa?.[c9] || []).slice()
  const memorizzato = cartella.icd10?.[c9]
  if (memorizzato && alternative.indexOf(memorizzato) === -1) alternative.unshift(memorizzato)
  return { scelto: memorizzato || alternative[0] || null, alternative, sceltoAMano: Boolean(memorizzato) }
}
/** ricorda quale ICD-10 accompagna una diagnosi ICD-9 della cartella */
export function conIcd10(cartella, c9, c10) {
  const icd10 = { ...(cartella.icd10 || {}) }
  if (c10) icd10[c9] = c10; else delete icd10[c9]
  return { ...cartella, icd10 }
}

/** testo con entrambe le classificazioni: ogni diagnosi ICD-9 seguita dal suo ICD-10 */
export function testoDoppio(sdo, cartella, equivalenze, icd10) {
  const riga = (c) => {
    const v = voceDi(sdo, 'diag', c)
    const { scelto } = icd10Per(cartella, equivalenze, c)
    const d10 = scelto && icd10?.perCodice[scelto]?.d
    return c + ' – ' + (v ? frase(v.d) : '?') + (scelto ? '  [ICD-10: ' + scelto + (d10 ? ' ' + d10 : '') + ']' : '')
  }
  const rigaProc = (c) => { const v = voceDi(sdo, 'proc', c); return c + ' – ' + (v ? frase(v.d) : '?') }
  const parti = []
  parti.push('DIAGNOSI PRINCIPALE: ' + (cartella.principale ? riga(cartella.principale) : '—'))
  parti.push('DIAGNOSI SECONDARIE:' + (cartella.secondarie.length ? '\n' + cartella.secondarie.map((c, i) => '  ' + (i + 1) + '. ' + riga(c)).join('\n') : ' —'))
  parti.push('PROCEDURE (ICD-9-CM):' + (cartella.procedure.length ? '\n' + cartella.procedure.map((c, i) => '  ' + (i === 0 ? 'P' : i) + '. ' + rigaProc(c)).join('\n') : ' —'))
  return parti.join('\n')
}
