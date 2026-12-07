// =====================================================================
//  Impegnative e codici prestazioni (Catalogo regionale Puglia): logica.
//
//  È la logica dello strumento "Impegnative" del sito, portata qui senza
//  cambiarne le regole e separata dall'interfaccia (funzioni "pure").
//  In più c'è la LISTA: le prestazioni scelte per un paziente (o in
//  ricerca libera), da cui si ricava il testo per l'impegnativa.
//
//  Dati (cartella data/ del sito): catalogo_puglia.json, sinonimi.json,
//  strutture.json, percorsi.json, discipline.json.
// =====================================================================

export const MAX_RISULTATI = 50
export const MAX_PER_IMPEGNATIVA = 8 // prestazioni della stessa branca su una stessa impegnativa
export const LISTA_VUOTA = Object.freeze({ voci: [], quesito: '' })
export const ETICHETTE_TIPO = { prima_visita: 'Prima visita', controllo: 'Controllo', esame_o_altro: 'Esame / altro' }

/* "polisonnografia" deve trovare "POLISONNOGRAFIA" e "velocita" deve trovare "velocità":
   minuscole + forma NFD, che separa le lettere dagli accenti, poi via gli accenti. */
export function normalizza(testo) {
  return (testo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/* ---------- classificazione per disciplina ----------
   Il PDF regionale non contiene la branca: la classificazione viene da regole curate in
   data/discipline.json (parole nella denominazione o prefissi del codice nomenclatore).
   L'ordine del file conta: vince la prima corrispondenza. */
function criteriMatch(criteri, testo, codNom) {
  for (const parola of (criteri.parole || [])) if (testo.indexOf(normalizza(parola)) !== -1) return true
  for (const prefisso of (criteri.prefissi || [])) if (codNom.indexOf(prefisso) === 0) return true
  return false
}
function classifica(discipline, p) {
  const testo = normalizza(p.denominazione_estesa + ' ' + p.denominazione_nomenclatore)
  const cod = p.codice_nomenclatore
  for (const d of (discipline.discipline || [])) {
    for (const s of (d.sottocategorie || [])) if (criteriMatch(s.criteri, testo, cod)) return { disciplina: d.nome, sottocategoria: s.nome }
    if (criteriMatch(d.criteri, testo, cod)) return { disciplina: d.nome, sottocategoria: null }
  }
  return { disciplina: null, sottocategoria: null }
}

/** dai 5 file di dati costruisce l'oggetto "imp" usato da tutte le altre funzioni */
export function creaImp({ catalogo, sinonimi, strutture, percorsi, discipline }) {
  sinonimi = sinonimi || { voci: [] }
  strutture = strutture || { strutture: [] }
  percorsi = percorsi || { meta: {}, percorsi: [] }
  discipline = discipline || { discipline: [] }

  // codice → voci del dizionario dei sinonimi che lo citano (termini e note)
  const vociPerCodice = {}
  for (const voce of (sinonimi.voci || [])) for (const codice of (voce.codici || [])) (vociPerCodice[codice] = vociPerCodice[codice] || []).push(voce)

  // Per ogni prestazione UNA stringa con tutto ciò su cui si può cercare: la ricerca è un test di sottostringa.
  const indice = catalogo.prestazioni.map((p) => {
    const voci = vociPerCodice[p.codice_regionale_alfa] || []
    const classe = classifica(discipline, p)
    return {
      p, note: voci.map((v) => v.nota).filter(Boolean),
      disciplina: classe.disciplina, sottocategoria: classe.sottocategoria,
      testo: normalizza(p.denominazione_estesa + ' ' + p.denominazione_nomenclatore + ' ' + p.codice_nomenclatore + ' ' +
        p.codice_regionale_alfa + ' ' + p.codice_regionale_num + ' ' + voci.flatMap((v) => v.termini || []).join(' ')),
    }
  })
  // il codice NUMERICO è l'unica chiave davvero univoca del catalogo (alcuni alfanumerici sono duplicati)
  const perNumero = {}
  for (const voce of indice) perNumero[voce.p.codice_regionale_num] = voce

  // un "percorso" raggruppa le prestazioni che si richiedono insieme per uno scenario clinico
  const indicePercorsi = (percorsi.percorsi || []).map((pc) => {
    const prestazioni = (pc.codici_num || []).map((n) => perNumero[n]?.p).filter(Boolean)
    return {
      pc, prestazioni,
      testo: normalizza(pc.titolo + ' ' + (pc.quando || '') + ' ' + (pc.termini || []).join(' ') + ' ' +
        prestazioni.map((p) => p.denominazione_estesa + ' ' + p.codice_regionale_alfa + ' ' + p.codice_regionale_num).join(' ')),
    }
  })

  // menu delle discipline con il numero di prestazioni (solo quelle che ne hanno)
  const conta = {}, contaSotto = {}
  for (const v of indice) {
    if (!v.disciplina) continue
    conta[v.disciplina] = (conta[v.disciplina] || 0) + 1
    if (v.sottocategoria) { const k = v.disciplina + '|' + v.sottocategoria; contaSotto[k] = (contaSotto[k] || 0) + 1 }
  }
  const menuDiscipline = (discipline.discipline || []).filter((d) => conta[d.nome]).map((d) => ({
    nome: d.nome, n: conta[d.nome],
    sottocategorie: (d.sottocategorie || []).filter((s) => contaSotto[d.nome + '|' + s.nome]).map((s) => ({ nome: s.nome, n: contaSotto[d.nome + '|' + s.nome] })),
  }))

  return { catalogo, sinonimi, strutture, percorsi, discipline, indice, perNumero, indicePercorsi, menuDiscipline }
}

// ---------- ricerca ----------
// filtri = { tipo: 'tutte' | 'prima_visita' | 'controllo' | 'esame_o_altro', disciplina: '', sottocategoria: '' }
export const FILTRI_VUOTI = Object.freeze({ tipo: 'tutte', disciplina: '', sottocategoria: '' })
export const senzaFiltri = (f) => f.tipo === 'tutte' && !f.disciplina

/** ogni parola digitata deve comparire, in qualunque ordine */
export function cerca(imp, query, filtri = FILTRI_VUOTI) {
  const tokens = normalizza(query).split(/\s+/).filter(Boolean)
  return imp.indice.filter((voce) => {
    if (filtri.tipo !== 'tutte' && voce.p.tipo !== filtri.tipo) return false
    if (filtri.disciplina && voce.disciplina !== filtri.disciplina) return false
    if (filtri.sottocategoria && voce.sottocategoria !== filtri.sottocategoria) return false
    return tokens.every((t) => voce.testo.indexOf(t) !== -1)
  })
}
/** i percorsi non hanno tipo né disciplina: con un filtro attivo non si mostrano */
export function cercaPercorsi(imp, query, filtri = FILTRI_VUOTI) {
  if (!senzaFiltri(filtri)) return []
  const tokens = normalizza(query).split(/\s+/).filter(Boolean)
  return imp.indicePercorsi.filter((voce) => tokens.every((t) => voce.testo.indexOf(t) !== -1))
}
/** strutture che dichiarano questo codice (i segnaposto d'esempio non si mostrano mai) */
export function doveEseguire(imp, p) {
  return (imp.strutture.strutture || []).filter((s) => !s.esempio && (s.codici || []).indexOf(p.codice_regionale_alfa) !== -1)
}

// ---------- testo per l'impegnativa ----------
const riga = (p) => p.denominazione_estesa + ' (cod. ' + p.codice_regionale_alfa + ')'
const quesitoTesto = (q) => '— Quesito diagnostico: ' + (String(q || '').trim() || '______')
/** dicitura ESATTA del catalogo + codice, con lo spazio per il quesito diagnostico */
export const testoImpegnativa = (p, quesito) => riga(p) + ' ' + quesitoTesto(quesito)
export const testoImpegnativaPercorso = (voce, quesito) => voce.prestazioni.map(riga).join('\n') + '\n' + quesitoTesto(quesito)

// ---------- lista delle prestazioni scelte ----------
// lista = { voci: [codice numerico, ...], quesito: 'testo' }
export function pulisciLista(imp, l) {
  const x = l && typeof l === 'object' ? l : {}
  return { voci: [...new Set((x.voci || []).map(String))].filter((n) => imp.perNumero[n]), quesito: String(x.quesito || '') }
}
export const prestazioniDi = (imp, lista) => lista.voci.map((n) => imp.perNumero[n]?.p).filter(Boolean)
/** aggiunge una o più prestazioni (codici numerici), senza doppioni */
export function aggiungi(lista, numeri) {
  const nuove = [].concat(numeri).map(String).filter((n) => lista.voci.indexOf(n) === -1)
  if (!nuove.length) return { lista, msg: 'Già nella lista' }
  return { lista: { ...lista, voci: lista.voci.concat(nuove) }, msg: nuove.length === 1 ? 'Aggiunta alla lista' : nuove.length + ' prestazioni aggiunte alla lista' }
}
export const togli = (lista, numero) => ({ lista: { ...lista, voci: lista.voci.filter((n) => n !== String(numero)) }, msg: 'Tolta dalla lista' })
export function testoLista(imp, lista) {
  const ps = prestazioniDi(imp, lista)
  return ps.length ? ps.map(riga).join('\n') + '\n' + quesitoTesto(lista.quesito) : ''
}
