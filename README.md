Creative Commons Attribuzione - Non commerciale - Condividi allo stesso modo 4.0 Internazionale (CC BY-NC-SA 4.0)

Questo lavoro è concesso in licenza sotto la licenza Creative Commons Attribuzione - Non commerciale - Condividi allo stesso modo 4.0 Internazionale.

Tu sei libero di:
- Condividere — riprodurre, distribuire, comunicare al pubblico, esporre in pubblico, rappresentare, eseguire e recitare questo materiale con qualsiasi mezzo e formato.
- Modificare — remixare, trasformare il materiale e basarti su di esso per le tue opere.
  alle seguenti condizioni:
  - Attribuzione — Devi riconoscere una menzione di paternità adeguata, fornire un link alla licenza e indicare se sono state effettuate modifiche.
  - Non commerciale — Non puoi usare il materiale per scopi commerciali.
  - Condividi allo stesso modo — Se remixi, trasformi il materiale o ti basi su di esso, devi distribuire i tuoi contributi con la stessa licenza del materiale originario.

Autore: Fedele Luisi
Data: 22/08/2025
Coautore: Domenico Mezzapesa
Data: 19/09/2025

Testo completo della licenza:
https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode.it

## Licenza
⚠️ **Importante**: A partire dal 22/08/2025, tutti i contenuti di questo repository sono distribuiti sotto licenza **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.it)**.

- Puoi **condividere e modificare** i materiali **solo per scopi non commerciali**.
- Devi **citare l’autore originale** (Fedele Luisi) e **il coautore** e **condividere eventuali modifiche con la stessa licenza**.
- I contenuti pubblicati prima del 22/08/2025 sono retroattivamente coperti da questa licenza.

[![Licenza Creative Commons](https://i.creativecommons.org/l/by-nc-sa/4.0/88x31.png)](http://creativecommons.org/licenses/by-nc-sa/4.0/)

## App Android (APK)

Nella cartella [`android/`](android/README.md) c'è un'app Android minimale che
impacchetta questo sito in un APK, per uso personale e da condividere senza
store. Per pubblicare una nuova versione basta un tag:

```
git tag v1.1.0 && git push origin v1.1.0
```

GitHub Actions compila, firma e allega l'APK a una Release. Istruzioni
complete (chiave di firma, numerazione, build locale) in
[`android/README.md`](android/README.md).

## Flashcard: ripetizione spaziata e salvataggio del progresso

Le pagine di flashcard (`Schemi1/flashcard_completo.html`,
`flashcardIVanno.html`, `quiz_ripasso.html`) usano un unico motore condiviso,
`Schemi1/flashcards-engine.js`. Ogni pagina contiene solo le carte e una
chiamata `NeuroCards.init({...})`.

I mazzi "Canovacci" e "III anno" sono confluiti nel mazzo completo (carte
raggruppate per argomento, duplicati eliminati, contenuti aggiornati): le
vecchie pagine rimandano a `flashcard_completo.html`. L'opzione `mergeDecks`
di `NeuroCards.init` importa, alla prima apertura, scadenze e carte personali
salvate sotto `neuroCards:canovacci` e `neuroCards:3anno`, traducendo i
vecchi id in quelli nuovi (una carta già studiata nel completo non viene
sovrascritta).

Come funziona:

- **Scadenze vere (SM-2).** Ogni carta ha una data di scadenza. "Facile" la
  prima volta = 4 giorni, "Medio" = 1 giorno poi 6, poi l'intervallo si
  moltiplica per l'*ease* (tra 1.3 e 3.0). "Difficile" azzera l'intervallo:
  la carta ricompare dopo 5 carte nella stessa sessione e poi domani.
  Sui pulsanti è indicato l'intervallo che ogni risposta produrrà.
- **Coda di oggi.** All'apertura si studiano le carte scadute (le più in
  ritardo per prime) più al massimo 20 carte nuove al giorno. A coda vuota
  la pagina dice quando ricompariranno le prossime carte e permette di
  studiare comunque (altre nuove o tutte le carte).
- **Ripresa della sessione.** Ordine della coda, posizione e statistiche
  sono salvati: chiudendo e riaprendo la pagina lo stesso giorno si riparte
  dalla carta in cui si era rimasti.
- **Contenuto separato dal progresso.** In `localStorage` (chiave
  `neuroCards:<mazzo>`, una per pagina) restano solo scadenze, statistiche,
  modifiche puntuali per id e carte aggiunte dall'utente. Le carte vivono
  nell'HTML: una correzione nel repository arriva a tutti. I vecchi
  salvataggi (`neuroCards*Progress`) vengono migrati automaticamente alla
  prima apertura, ricostruendo le scadenze dall'ultima data di studio.
- **Backup.** "Esporta backup" scarica un JSON del progresso; "Importa
  backup" lo ricarica (accetta anche i vecchi file). Il progresso è per
  browser/dispositivo: per passare da telefono a PC usare il backup.

Per aggiungere carte a un mazzo basta inserirle nell'array `flashcardsData`
della pagina con un `id` numerico nuovo (mai riutilizzare un id: è la chiave
del progresso). Per modificare l'algoritmo o i limiti (`newPerDay`,
`learnGap`, `maxInterval`) si interviene solo in `flashcards-engine.js`.

### Quiz a risposta multipla

`Schemi1/quiz_ripasso.html` usa lo stesso motore delle flashcard: una
carta con `options` (elenco delle opzioni) e `correct` (indice, da 0,
dell'opzione giusta) viene mostrata come quiz. Si sceglie un'opzione, poi
compaiono verdetto e spiegazione (campo `answer`). Le opzioni sono mescolate
a ogni presentazione (`keepOrder: true` per non mescolarle); il campo
opzionale `n` mostra un numero di riferimento nella riga informativa.

La ripetizione spaziata è identica a quella delle flashcard: una risposta
sbagliata vale "Difficile" (ricompare dopo poche carte e poi domani); dopo
una risposta giusta si indica quanto si era sicuri ("Lo sapevo" = Facile,
"Ero incerto" = Medio, "Da rivedere" = Difficile), così una risposta
indovinata non viene rinviata di 4 giorni. Il progresso è in
`localStorage` sotto `neuroCards:quiz`. Nei modali di modifica e
aggiunta il campo "Opzioni" accetta una riga per opzione, con la corretta
preceduta da `*`; lasciato vuoto, la carta è una flashcard classica.

## Pagina "Psicofarmaci in neurologia"

`Schemi1/psicofarmaci.html` è lo schema di scelta di antidepressivi e
antipsicotici nel paziente neurologico (scelta rapida, schede dei singoli
farmaci, agitazione acuta, demenza e Parkinson, interazioni). È la **fonte
unica** per dosi e prescrizioni di questi farmaci: le altre pagine (demenze,
dolore neuropatico, Parkinson) vi rimandano con un link invece di ripetere i
dati.

- Ogni farmaco è un blocco `<details class="card" id="...">`: il link
  `psicofarmaci.html#clozapina` apre direttamente quella scheda.
- Le righe di prescrizione sono `<li class="rx">`: lo script in fondo alla
  pagina aggiunge a ciascuna il pulsante "Copia".
- Il campo di ricerca filtra le righe della "Scelta rapida" e le schede.
- `Schemi1/psicofarmaci_fonti.html` è la traccia della revisione: ogni
  affermazione dello schema originale con l'esito del confronto con le fonti
  (UpToDate, RCP). Non è nell'indice: vi si arriva dalla sezione "Fonti".

Le pagine si modificano a mano, come gli altri schemi.

## Strumento "Impegnative e codici prestazioni – Puglia"

`strumenti/codici/index.html#impegnative` (sorgenti in
`strumenti-src/src/impegnative/`; la vecchia pagina
`strumenti/impegnative.html` è solo un rimando). Cerca nel Catalogo Regionale
delle Prestazioni di Specialistica Ambulatoriale (Regione Puglia) la dicitura
esatta e i codici da usare sull'impegnativa (es. "sonno" → PRIMA VISITA
NEUROLOGICA - DISTURBI DEL SONNO, cod. 89.13.00.04 / 10244). È uno strumento
**non ufficiale**: fanno sempre fede il catalogo regionale e il CUP.

Oltre a ricerca, filtri e percorsi c'è la **lista**: le prestazioni scelte,
con il quesito diagnostico e il testo pronto da copiare. Resta nel
`localStorage` del browser (`impegnative:lista`); non contiene dati di
pazienti.

`impegnative/motore.js` contiene la logica (ricerca, classificazione,
percorsi, testo) come funzioni senza interfaccia; `impegnative/Impegnative.jsx`
è l'interfaccia.

### Rigenerare il catalogo quando la Regione lo aggiorna

```
pip install -r pipeline/requirements.txt
python pipeline/parse_catalogo.py
```

Lo script scarica il PDF ufficiale (o usa `pipeline/catalogo.pdf` se il
download fallisce: in quel caso scaricalo a mano e salvalo lì), estrae le
prestazioni, esegue le validazioni (univocità dei codici e test di verità
nota) e solo se tutto passa scrive `data/catalogo_puglia.json`. Le righe
scartate finiscono in `pipeline/report_parsing.txt`: va controllato dopo ogni
run. Ricordati di committare il JSON rigenerato perché GitHub Pages serve i
file dal repository.

### Aggiungere sinonimi

In `data/sinonimi.json` ogni voce mappa una lista di `termini` clinici su una
lista di `codici` regionali alfanumerici (campo `nota` opzionale, mostrato
nella scheda). Regola: inserire solo codici presenti in
`data/catalogo_puglia.json` — il parser li verifica a ogni esecuzione e
segnala quelli inesistenti. Le voci con `codici` vuoto sono promemoria da
completare e non compaiono nella ricerca.

### Aggiungere percorsi (scenari multi-prestazione)

In `data/percorsi.json` ogni percorso raggruppa le prestazioni che si
richiedono insieme per uno scenario clinico (es. RM encefalo + rachide in
toto per malattie demielinizzanti), con pulsante "Copia elenco per
impegnativa" nella pagina. Le prestazioni si referenziano col **codice
numerico** (campo `codici_num`), che nel catalogo è univoco; `termini`
sono le parole con cui il percorso viene trovato nella ricerca. Anche
questi codici vengono verificati dal parser a ogni esecuzione.

### Filtro per disciplina e sottocategoria

Il PDF regionale non indica la branca, quindi la classificazione per
disciplina (Neurologia, Pneumologia…) e sottocategoria (Malattie
demielinizzanti, Disturbi del movimento…) è definita da regole curate in
`data/discipline.json`: una prestazione appartiene a una voce se la
denominazione contiene una delle `parole` (senza distinzione di
maiuscole/accenti) o se il codice nomenclatore inizia con uno dei
`prefissi`. **L'ordine del file conta**: vince la prima corrispondenza,
quindi le regole più specifiche vanno messe prima. Il parser stampa a
ogni esecuzione la copertura della classificazione (oggi 100%) ed elenca
le prestazioni non classificate, così dopo un aggiornamento regionale si
vede subito cosa manca.

### Aggiungere strutture ("dove eseguirla")

In `data/strutture.json` copia la voce d'esempio, **togli** il campo
`"esempio": true` (le voci d'esempio non vengono mostrate), compila presidio,
`asl`, `citta`, `prenotazione` e la data in `verificato_il`, ed elenca in
`codici` le prestazioni offerte. Aggiorna `meta.aggiornato_il`.


## Strumento "Prontuario terapie per indicazione" (riservato)

`strumenti/prontuario.html` è un prontuario di consultazione rapida (terapie
per indicazione clinica, dosi calcolate sul peso, prescrizioni in formato Pr/S
da copiare). È protetto da password: nel repository c'è solo la versione
**cifrata** (AES-256-GCM, chiave derivata dalla password con PBKDF2-SHA256,
600.000 iterazioni) e il browser la decifra dopo l'inserimento della password.
La password non è salvata nel repository; la casella "Ricorda su questo
dispositivo" conserva la chiave nel localStorage del browser, e il link in
fondo alla pagina la cancella.

Per aggiornarlo:

1. modifica la versione in chiaro (`prontuario.chiaro.html`, tenuta **fuori**
   dal repository; `*.chiaro.html` è in `.gitignore`);
2. cifrala: `pip install cryptography` e poi
   `python3 pipeline/cifra_pagina.py prontuario.chiaro.html strumenti/prontuario.html`
   (la password viene chiesta a terminale);
3. fai commit solo di `strumenti/prontuario.html`.

Ricifrare cambia il "sale": chi aveva scelto "Ricorda" dovrà reinserire la
password una volta. Lo stesso script può proteggere altre pagine (titolo e
chiave di localStorage come terzo e quarto argomento).


## Strumento "Codici SDO – ICD-9-CM per la neurologia"

`strumenti/codici/index.html#sdo` (sorgenti in `strumenti-src/src/sdo/`; la
vecchia pagina `strumenti/sdo.html` è solo un rimando). Qui lavora in
**ricerca libera**: nessun paziente, la cartella dei codici in compilazione
resta nel `localStorage` (chiave `sdo:cartella`).

Com'è diviso il codice: `sdo/motore.js` contiene la logica (ricerca, cartella,
controlli) come funzioni senza interfaccia; `sdo/Sdo.jsx` è l'interfaccia;
`sdo/dati.js` carica i JSON di `data/`.

Aiuta a compilare la parte clinica della Scheda di
Dimissione Ospedaliera: cerca i codici ICD-9-CM 2007 (diagnosi e procedure)
per termine clinico, sigla di reparto o codice, oppure a partire da una frase
("ictus ischemico con disfagia e FA") che viene spezzata in candidati per ogni
parte; propone per gli scenari neurologici più frequenti la principale tipica e
una checklist di secondarie (con l'indicazione CC) e procedure; tiene una
"cartella" di codici in compilazione a cui applica controlli di appropriatezza
(codice non terminale, codici E/V in principale, sintomo in principale,
coppie incompatibili, codici di manifestazione senza la causa, ordine
sbagliato, suggerimenti); produce il testo da copiare nel gestionale. Lo
strumento è **non ufficiale** e in questo sito **non tratta dati del
paziente**: fanno fede il manuale ministeriale e le linee guida di codifica
della Regione Puglia e dell'azienda. Preferiti e "pacchetti" restano nel
`localStorage` del dispositivo (`sdo:preferiti`, `sdo:pacchetti`).

### ICD-10 accanto all'ICD-9

La SDO si compila in ICD-9-CM, ma spesso si cerca e si ragiona in ICD-10. Per
questo:

- nella scheda **Cerca** un selettore sceglie se cercare **in ICD-9** o **in
  ICD-10**. In ICD-10 si cerca per codice (`G35`, `I63.9`) o per termine, in
  italiano o in inglese; ogni risultato mostra il codice **ICD-9-CM
  corrispondente**, che è quello che entra in cartella. Le procedure si
  cercano solo in ICD-9;
- nella **Cartella** ogni diagnosi mostra entrambi i codici: l'ICD-9 e,
  sotto, l'ICD-10 (quello con cui è stata cercata, altrimenti il
  corrispondente dalle tabelle; se ce n'è più d'uno si sceglie da un menu). La
  scelta è salvata con la cartella (campo `icd10`);
- il testo da copiare esiste in tre forme: con ICD-9 e ICD-10, solo ICD-9 con
  descrizioni, soli codici ICD-9.

Dati: `python pipeline/parse_icd10.py` legge le sorgenti in
`pipeline/sorgenti/icd10/` (non versionate, ~10 MB: l'elenco ufficiale
ICD-10-CM del CDC e le *General Equivalence Mappings* di CMS, entrambe di
pubblico dominio; le istruzioni per scaricarle sono in cima allo script) e
scrive `data/icd10cm.json` (elenco completo con le corrispondenze, ~8 MB,
caricato solo quando serve e non incluso nel precache) e
`data/icd9_a_icd10.json` (ICD-9 → ICD-10, soli codici, sempre disponibile).

Limiti, riportati anche nell'app: l'ICD-10-CM è la versione statunitense, con
**descrizioni in inglese** (in Italia il riferimento è l'ICD-10-IM, che ne
deriva e può differire in alcuni punti); le corrispondenze puntano
all'ICD-9-CM statunitense e vengono riportate all'edizione italiana 2007
risalendo al codice "padre" quando serve (segnate come approssimate); i
codici ICD-10 successivi al 2018 ereditano la corrispondenza del codice più
vicino. Sono **suggerimenti da verificare**, non una transcodifica ufficiale.

### Dati e pipeline

```
python pipeline/parse_icd9.py
```

Lo script legge `pipeline/sorgenti/CodeSystem_ICD9CM_diagnosi.fsh` (elenco
diagnosi ICD-9-CM edizione italiana 2007 pubblicato da HL7 Italia nel repo
`hl7-it/teleassistenza`, licenza CC0) e scrive `data/icd9cm_diagnosi.json`
(16.285 codici, con capitolo e flag "terminale" = codificabile). Per le
procedure usa il sottoinsieme neurologico curato a mano in
`data/icd9cm_procedure_neuro.json` (elenco **parziale**, descrizioni da
verificare sul manuale: campo `verificato`); se in `pipeline/sorgenti/` è
presente `icd9cm_procedure.csv` (`codice;descrizione`, l'elenco completo del
vol. 3 ricavato dal manuale ministeriale) usa quello e segna l'elenco come
completo. Prima di scrivere valida `data/sdo_sinonimi.json`,
`data/sdo_scenari.json` e `data/sdo_regole.json`: un codice inesistente blocca
la scrittura. Il report è in `pipeline/report_icd9.txt`.

### File curati

- `data/sdo_sinonimi.json`: termini e sigle di reparto → codici (`diagnosi`,
  `procedure`, `nota` facoltativa).
- `data/sdo_scenari.json`: scenari di ricovero con `principale` (codice +
  quando usarlo), `secondarie` (codice, `cc`, nota), `procedure`, `note`.
  Il flag `cc` è indicativo (lista CC del grouper CMS-DRG v24 ricostruita a
  memoria): va verificato con il grouper aziendale.
- `data/sdo_regole.json`: regole dichiarative applicate alla cartella
  (`mai_principale`, `principale_avviso`, `sintomo_principale`,
  `incompatibili`, `richiede` con `prima`, `suggerisce`, `nota_codice`); i
  codici si indicano anche per prefisso (`434.` = tutti i 434.xx).

Ogni modifica ai file curati va seguita da `python pipeline/parse_icd9.py`.


## Gli strumenti amministrativi: come sono fatti

Codici SDO e Impegnative sono una piccola applicazione (React + Vite) nella
cartella `strumenti-src/`, pubblicata già costruita in `strumenti/codici/`:

| Cosa | Dove |
|---|---|
| Sorgenti | `strumenti-src/src/` (`sdo/`, `impegnative/`, `strumenti/` per i pezzi e gli stili comuni, `main.jsx`, `base.css`) |
| Dati | `data/*.json` (prodotti dagli script di `pipeline/`) |
| Versione pubblicata (generata, **non modificare a mano**) | `strumenti/codici/` |

### Modificare e ripubblicare

GitHub Pages serve i file così come sono nel repository, quindi dopo ogni
modifica ai sorgenti va rigenerata la cartella `strumenti/codici/` (serve
Node.js 20 o successivo):

```
cd strumenti-src
npm install        # solo la prima volta
npm run dev        # prova in locale su http://localhost:5173
npm run build      # rigenera ../strumenti/codici/
```

poi si fa commit sia di `strumenti-src/` sia di `strumenti/codici/`. Il file
generato ha un nome fisso (`assets/strumenti.js`), elencato nel precache di
`sw.js`: così gli strumenti funzionano offline anche senza averli mai aperti.
Se cambiano solo i dati (`data/*.json`) non serve ricostruire nulla.

### Riuso da parte dell'app "Neuro Reparto"

L'app [Neuro Reparto](https://github.com/fedele93/MoNeuro) (repository
MoNeuro: letti, attività, consegne, consulenze, rubrica) riusa **tali e
quali** questi strumenti, legandoli ai pazienti: a ogni sua costruzione copia
da qui `strumenti-src/src/{sdo,impegnative,strumenti}`, i file di `data/` e
`strumenti/prontuario.html`. Questo repository resta l'unica fonte di quei
pezzi; una correzione fatta qui arriva là alla pubblicazione successiva.

- Gli stili dei due strumenti stanno in `strumenti-src/src/strumenti/strumenti.css`
  e usano i colori di base dell'app che li ospita.
- La cartella dei dati è configurabile con `VITE_DATI` (qui vale il
  predefinito `../../data/`).
- I componenti accettano un paziente e una funzione di salvataggio: qui non
  vengono passati (ricerca libera), nell'app sì.

Attenzione a non rinominare o spostare quelle cartelle senza aggiornare
`scripts/prendi-strumenti.mjs` nell'altro repository.

### La vecchia sezione "Reparto"

Per un breve periodo l'app di reparto è stata una sezione di questo sito
(`strumenti/reparto/`). Ora vive solo nel repository MoNeuro. In
`strumenti/reparto/index.html` resta una pagina di cortesia: spiega dove si è
trasferita e, se nel browser sono rimasti dati inseriti allora, permette di
scaricarli come backup (nel formato che la nuova app ripristina) e di
cancellarli dal dispositivo.
