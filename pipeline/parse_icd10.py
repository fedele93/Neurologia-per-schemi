#!/usr/bin/env python3
"""Prepara i dati ICD-10 per lo strumento "Codici SDO" (sezione Reparto).

La SDO si compila in ICD-9-CM (edizione italiana 2007), ma spesso si cerca e si
ragiona in ICD-10. Questo script produce due file:

  data/icd10cm.json         tutti i codici ICD-10-CM con la descrizione ufficiale
                            (in inglese) e, per ciascuno, i codici ICD-9-CM
                            corrispondenti. Serve alla RICERCA in ICD-10.
                            È grande (alcuni MB): l'app lo carica solo quando serve.
  data/icd9_a_icd10.json    per ogni codice ICD-9-CM dell'elenco italiano, i codici
                            ICD-10-CM corrispondenti (soli codici: è piccolo e sempre
                            disponibile). Serve a mostrare l'ICD-10 accanto a ogni
                            codice della cartella; la descrizione viene da icd10cm.json.

Fonti (tutte di pubblico dominio, da mettere in pipeline/sorgenti/icd10/):

  icd10cm-codes-2024.txt    elenco ufficiale ICD-10-CM FY2024 (CDC/NCHS)
  icd10cmtoicd9gem.csv      General Equivalence Mappings ICD-10-CM -> ICD-9-CM (CMS, 2018)
  icd9toicd10cmgem.csv      General Equivalence Mappings ICD-9-CM -> ICD-10-CM (CMS, 2018)

Si scaricano da https://www.cdc.gov/nchs/icd/icd-10-cm/files.html e
https://www.cms.gov/medicare/coding-billing/icd-10-codes ; gli stessi file, già in
CSV, sono inclusi nel pacchetto Python "icd-mappings" (cartella data_files).
Queste sorgenti NON sono versionate (pesano ~10 MB): vedi .gitignore.

Limiti da conoscere (riportati anche nell'app):
  - ICD-10-CM è la versione statunitense: le descrizioni sono in inglese. In Italia
    la versione di riferimento è l'ICD-10-IM, che ne deriva; codici e diciture
    possono differire in alcuni punti.
  - Le corrispondenze (GEM) puntano all'ICD-9-CM statunitense, più recente
    dell'edizione italiana 2007. Quando un codice ICD-9 non esiste nell'elenco
    italiano viene sostituito dal codice "padre" che esiste, e la corrispondenza
    è segnata come approssimata.
  - Una corrispondenza è un SUGGERIMENTO: il codice ICD-9 va sempre verificato.

Uso:  python pipeline/parse_icd10.py
"""
import csv
import json
import sys
from datetime import date
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
SORGENTI = Path(__file__).resolve().parent / "sorgenti" / "icd10"
F_CODICI = SORGENTI / "icd10cm-codes-2024.txt"
F_GEM_10_9 = SORGENTI / "icd10cmtoicd9gem.csv"
F_GEM_9_10 = SORGENTI / "icd9toicd10cmgem.csv"
ICD9_ITALIANO = RADICE / "data" / "icd9cm_diagnosi.json"
OUT_ICD10 = RADICE / "data" / "icd10cm.json"
OUT_ICD9_A_10 = RADICE / "data" / "icd9_a_icd10.json"
MAX_ALTERNATIVE = 8   # quanti ICD-10 al massimo per un codice ICD-9 (i più generici per primi)


def punto10(c):
    """A000 -> A00.0 ; G35 -> G35 (il punto va dopo il terzo carattere)"""
    return c if len(c) <= 3 else c[:3] + "." + c[3:]


def punto9(c):
    """43491 -> 434.91 ; E8880 -> E888.0 ; V5789 -> V57.89"""
    n = 4 if c.startswith("E") else 3
    return c if len(c) <= n else c[:n] + "." + c[n:]


def italiano(codice9, esistenti):
    """Riporta un codice ICD-9 statunitense all'elenco italiano 2007.

    Restituisce (codice, approssimato): se il codice non esiste si risale al "padre"
    (togliendo una cifra alla volta) finché se ne trova uno che esiste."""
    c = codice9
    while c and c not in esistenti:
        c = c[:-1].rstrip(".")
    if not c:
        return None, True
    return c, c != codice9


def leggi_gem(percorso):
    with percorso.open(encoding="utf-8", newline="") as f:
        yield from csv.DictReader(f)


def main():
    mancanti = [p.name for p in (F_CODICI, F_GEM_10_9, F_GEM_9_10) if not p.exists()]
    if mancanti:
        sys.exit(f"Mancano in {SORGENTI}: {', '.join(mancanti)}\n(vedi le fonti in cima a questo file)")
    if not ICD9_ITALIANO.exists():
        sys.exit("Manca data/icd9cm_diagnosi.json: esegui prima pipeline/parse_icd9.py")

    icd9 = json.loads(ICD9_ITALIANO.read_text(encoding="utf-8"))
    esistenti9 = {d["c"] for d in icd9["codici"]}
    terminali9 = {d["c"] for d in icd9["codici"] if d.get("t")}

    # ---- elenco ICD-10-CM: "A000    Cholera due to ..."
    descr10 = {}
    for riga in F_CODICI.read_text(encoding="utf-8").splitlines():
        if not riga.strip():
            continue
        codice, _, descrizione = riga.partition(" ")
        descr10[punto10(codice.strip())] = descrizione.strip()
    print(f"Codici ICD-10-CM letti: {len(descr10)}")

    # ---- ICD-10 -> ICD-9
    # per ogni ICD-10: elenco ordinato di codici ICD-9 italiani, più due segnali:
    #   "a" = almeno una corrispondenza è approssimata (per il GEM o perché riportata al codice padre)
    #   "k" = corrispondenza "a combinazione": il concetto ICD-10 si esprime con PIÙ codici ICD-9 insieme
    verso9 = {}
    fuori_elenco = 0
    for r in leggi_gem(F_GEM_10_9):
        c10 = punto10(r["icd10cm"])
        voce = verso9.setdefault(c10, {"i9": [], "a": False, "k": False})
        if r["no_map"] == "1" or r["icd9cm"] == "NoDx":
            continue
        c9, riportato = italiano(punto9(r["icd9cm"]), esistenti9)
        if c9 is None:
            continue
        fuori_elenco += riportato
        if c9 not in voce["i9"]:
            voce["i9"].append(c9)
        voce["a"] = voce["a"] or riportato or r["approximate"] == "1"
        voce["k"] = voce["k"] or r["combination"] == "1"

    # I codici ICD-10-CM introdotti dopo il 2018 non sono nel GEM: ereditano la corrispondenza
    # del codice ICD-10 più vicino che la possiede (stesso prefisso), segnata come approssimata.
    con_gem = sorted(c for c, v in verso9.items() if v["i9"])
    ereditati = 0

    def piu_vicino(c10):
        base = c10.replace(".", "")
        while len(base) >= 3:
            for cand in (punto10(base),):
                if verso9.get(cand, {}).get("i9"):
                    return cand
            # un "fratello" con lo stesso prefisso
            pref = punto10(base)
            import bisect
            i = bisect.bisect_left(con_gem, pref)
            if i < len(con_gem) and con_gem[i].replace(".", "").startswith(base):
                return con_gem[i]
            base = base[:-1]
        return None

    codici10 = []
    senza = 0
    for c10 in sorted(descr10):
        v = verso9.get(c10)
        if v is None:
            vicino = piu_vicino(c10)
            if vicino:
                v = {"i9": list(verso9[vicino]["i9"]), "a": True, "k": verso9[vicino]["k"]}
                ereditati += 1
            else:
                v = {"i9": [], "a": False, "k": False}
        if not v["i9"]:
            senza += 1
        segnali = ("a" if v["a"] else "") + ("k" if v["k"] else "")
        codici10.append([c10, descr10[c10], v["i9"], segnali])
    print(f"  con corrispondenza ICD-9: {len(codici10) - senza}; senza: {senza}; "
          f"ereditate da un codice vicino (codici successivi al 2018): {ereditati}")
    print(f"  corrispondenze riportate al codice padre (assenti nell'ICD-9 italiano 2007): {fuori_elenco}")

    # ---- ICD-9 (italiano) -> ICD-10
    da9 = {}
    for r in leggi_gem(F_GEM_9_10):
        if r["no_map"] == "1" or r["icd10cm"] == "NoDx":
            continue
        c10 = punto10(r["icd10cm"])
        if c10 not in descr10:
            continue   # codice ICD-10 del 2018 non più valido nel 2024
        da9.setdefault(punto9(r["icd9cm"]), [])
        if c10 not in da9[punto9(r["icd9cm"])]:
            da9[punto9(r["icd9cm"])].append(c10)
    # aggiungo anche le corrispondenze "al contrario" (ICD-10 che puntano a questo ICD-9):
    # il GEM 9->10 dà spesso un solo codice generico, mentre la scelta reale è più ampia
    inverso = {}
    for c10, _d, i9, _s in codici10:
        for c9 in i9:
            inverso.setdefault(c9, []).append(c10)

    mappa, usati = {}, set()
    scoperti = 0
    for c9 in sorted(terminali9):
        diretti = da9.get(c9)
        if diretti is None:
            # codice terminale in Italia ma suddiviso negli USA: unisco le corrispondenze dei "figli"
            diretti = []
            for figlio, lista in da9.items():
                if figlio.startswith(c9):
                    diretti += [x for x in lista if x not in diretti]
        tutti = diretti + [x for x in inverso.get(c9, []) if x not in diretti]
        # prima i diretti del GEM, poi gli altri dal più generico (codice più corto) al più specifico
        tutti = diretti + sorted((x for x in tutti if x not in diretti), key=lambda x: (len(x), x))
        if not tutti:
            scoperti += 1
            continue
        mappa[c9] = tutti[:MAX_ALTERNATIVE]
        usati.update(mappa[c9])
    print(f"Codici ICD-9 italiani terminali: {len(terminali9)}; con almeno un ICD-10: {len(mappa)}; senza: {scoperti}")

    # ---- verità nota: se una di queste salta, c'è un errore nelle sorgenti o nello script
    per10 = {c[0]: c for c in codici10}
    attesi = {"G35": "340", "I63.9": "434.91", "G20.A1": "332.0", "G12.21": "335.20", "G40.909": "345.90", "I61.9": "431"}
    for c10, c9 in attesi.items():
        if c10 not in per10 or c9 not in per10[c10][2]:
            sys.exit(f"Test di verità nota fallito: {c10} dovrebbe corrispondere a {c9}, trovato {per10.get(c10)}")
    for c9, c10 in {"340": "G35", "431": "I61.9", "332.0": "G20"}.items():
        if not any(x.startswith(c10) for x in mappa.get(c9, [])):
            sys.exit(f"Test di verità nota fallito: {c9} dovrebbe corrispondere a {c10}…, trovato {mappa.get(c9)}")

    fonte = ("ICD-10-CM FY2024 (CDC/NCHS) e General Equivalence Mappings 2018 (CMS): pubblico dominio. "
             "Descrizioni in inglese. Corrispondenze riportate all'ICD-9-CM italiano 2007.")
    OUT_ICD10.write_text(json.dumps({
        "meta": {"generato_il": date.today().isoformat(), "versione": "ICD-10-CM FY2024", "fonte": fonte,
                 "n_codici": len(codici10),
                 "campi": "[codice ICD-10, descrizione (inglese), [codici ICD-9-CM italiani], segnali: a=approssimata, k=combinazione]"},
        "codici": codici10,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    OUT_ICD9_A_10.write_text(json.dumps({
        "meta": {"generato_il": date.today().isoformat(), "versione": "ICD-10-CM FY2024", "fonte": fonte,
                 "n_codici": len(mappa)},
        "mappa": mappa,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Scritti {OUT_ICD10.relative_to(RADICE)} ({OUT_ICD10.stat().st_size // 1024} kB) e "
          f"{OUT_ICD9_A_10.relative_to(RADICE)} ({OUT_ICD9_A_10.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
