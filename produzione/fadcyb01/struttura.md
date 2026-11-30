# Cybersecurity industriale secondo la IEC 62443 – Fondamenti — FAD-CYB-01 (20h)

> Skeleton di produzione. Fonte: contenuto didattico ORIGINALE del committente in
> `_html/FAD-CYB-01_Fondamenti_IEC_62443.html` (un file: 6 moduli, slide di contenuto, domande di controllo con spiegazione, esercitazioni
> di classificazione, ordinamento e selezione, 6 test di fine modulo da 6 domande, esame estratto dagli stessi test).
> Estratto con `scripts/produzione/_estrai-fonte-cyb.mjs` in `_fonte/mNN.txt`, `_fonte/quiz.json` e `_fonte/attivita.json`.
> Mai copia verbatim: distillato in copioni parlati (stile marcello-v2, lista bianca dura).
> Riferimento: serie **IEC 62443** (testo protetto da copyright IEC, non disponibile qui): parti, requisiti FR, livelli SL
> e riferimenti normativi solo come nel materiale del committente. Il caso Pastificio Matese S.r.l. è di fantasia, del committente.
> Verifiche: checkpoint banca dalle domande di controllo e dai test di modulo del committente, estrazione 5, 80%;
> esame: banca dei 6 test di modulo del committente (36 domande), estrazione 20, soglia 75% (15 giuste), come il committente.
> Attività del committente: le esercitazioni diventano esercizi guidati narrati e slide interattive «Prova tu» (non bloccanti).
> Budget: 1200 minuti legali · target contenuti 1218 min (margine +1,5%).
> Slide ≈ 4,5 min di narrazione ciascuna (2,35 parole/s, marcello-v2). ID slide: `fadcyb01_mNN_sNNN`.
> Palette slide: **navy** (alternanza con l'ambra di fadpdr192).
> Destinatari: responsabili di impianto e di manutenzione, responsabili IT e OT, integratori di sistema, fornitori di automazione e consulenti che si avvicinano alla serie IEC 62443 · Livello: base e intermedio.
> Prezzo: 300 € (barrato 549 €). Certificato: provvisorio a fine corso, poi certificato accreditato CERTIS caricato dallo staff.

## Moduli (un modulo del committente = un modulo = una lezione della piattaforma)

| Mod | Titolo | Copre (fonte HTML) | Durata | Slide |
|---|---|---|---|---|
| M1 | Sistemi IACS e contesto OT | Benvenuto nel corso; Che cos’è un sistema IACS; IT e OT: priorità diverse; Il modello di riferimento a livelli; I componenti tipici; Perché l’OT è esposto; Incidenti che hanno fatto scuola; Conseguenze e legame con la safety; Il caso di studio: Pastificio Matese S.r.l. | 203 min | 45 |
| M2 | La serie IEC 62443: struttura e ruoli | Origine e campo di applicazione; I quattro gruppi di documenti; Le parti più usate; I ruoli principali; Tipi di documento; I livelli di maturità; Valutazioni e certificazioni; I ruoli nel caso di studio | 203 min | 45 |
| M3 | Concetti fondamentali: difesa in profondità, zone, condotti, livelli di sicurezza | La difesa in profondità; Le zone; I condotti; Zone e condotti nel caso di studio; I livelli di sicurezza (SL); Tre tipi di livello di sicurezza; Il livello di sicurezza come vettore; Altri principi di base | 203 min | 45 |
| M4 | Requisiti fondamentali e requisiti tecnici | I sette requisiti fondamentali; FR 1 e FR 2: chi accede e che cosa può fare; FR 3 e FR 4: integrità e riservatezza; FR 5, FR 6 e FR 7: flussi, eventi, disponibilità; La parte 3-3: requisiti di sistema; Come si legge un requisito: un esempio; La parte 4-2: requisiti di componente; I requisiti nel caso di studio | 203 min | 45 |
| M5 | Valutazione del rischio e progettazione | Perché si parte dal rischio; Il processo della parte 3-2; Passi 1 e 2: sistema in esame e valutazione iniziale; Passo 3: suddividere in zone e condotti; Passi 4 e 5: confronto e valutazione dettagliata; Una matrice di rischio di esempio; Passi 6 e 7: specifica e approvazione; Applicazione al caso di studio | 203 min | 45 |
| M6 | Programma di sicurezza e quadro normativo | Il programma di sicurezza dell’asset owner; Gli elementi del programma di sicurezza; Responsabilità di asset owner e fornitori; Parte 2-4 e parte 4-1 in sintesi; Il quadro normativo europeo; IEC 62443 e ISO/IEC 27001; Sintesi e passi successivi | 203 min | 45 |

**Totale: 1.218 min (20h 18m) · 270 slide.**

## Argomenti per modulo (slide per slide)

### M1 — Sistemi IACS e contesto OT (45 slide)
- Benvenuto e apertura del corso. Benvenuto nel corso. — 6 slide
- Che cos’è un sistema IACS. — 4 slide
- IT e OT: priorità diverse. — 4 slide
- Il modello di riferimento a livelli. — 4 slide
- I componenti tipici. — 7 slide
- Perché l’OT è esposto. — 3 slide
- Incidenti che hanno fatto scuola. — 3 slide
- Conseguenze e legame con la safety. — 7 slide
- Il caso di studio: Pastificio Matese S.r.l.. Verso il checkpoint. — 7 slide

### M2 — La serie IEC 62443: struttura e ruoli (45 slide)
- Bentornato e mappa dell'unità. Origine e campo di applicazione. — 5 slide
- I quattro gruppi di documenti. — 4 slide
- Le parti più usate. — 5 slide
- I ruoli principali. — 6 slide
- Tipi di documento. — 4 slide
- I livelli di maturità. — 5 slide
- Valutazioni e certificazioni. — 10 slide
- I ruoli nel caso di studio. Verso il checkpoint. — 6 slide

### M3 — Concetti fondamentali: difesa in profondità, zone, condotti, livelli di sicurezza (45 slide)
- Bentornato e mappa dell'unità. La difesa in profondità. — 3 slide
- Le zone. — 4 slide
- I condotti. — 4 slide
- Zone e condotti nel caso di studio. — 7 slide
- I livelli di sicurezza (SL). — 5 slide
- Tre tipi di livello di sicurezza. — 4 slide
- Il livello di sicurezza come vettore. — 4 slide
- Altri principi di base. Verso il checkpoint. — 14 slide

### M4 — Requisiti fondamentali e requisiti tecnici (45 slide)
- Bentornato e mappa dell'unità. I sette requisiti fondamentali. — 6 slide
- FR 1 e FR 2: chi accede e che cosa può fare. — 4 slide
- FR 3 e FR 4: integrità e riservatezza. — 3 slide
- FR 5, FR 6 e FR 7: flussi, eventi, disponibilità. — 6 slide
- La parte 3-3: requisiti di sistema. — 4 slide
- Come si legge un requisito: un esempio. — 4 slide
- La parte 4-2: requisiti di componente. — 10 slide
- I requisiti nel caso di studio. Verso il checkpoint. — 8 slide

### M5 — Valutazione del rischio e progettazione (45 slide)
- Bentornato e mappa dell'unità. Perché si parte dal rischio. — 5 slide
- Il processo della parte 3-2. — 4 slide
- Passi 1 e 2: sistema in esame e valutazione iniziale. — 4 slide
- Passo 3: suddividere in zone e condotti. — 7 slide
- Passi 4 e 5: confronto e valutazione dettagliata. — 4 slide
- Una matrice di rischio di esempio. — 4 slide
- Passi 6 e 7: specifica e approvazione. — 8 slide
- Applicazione al caso di studio. Verso il checkpoint. — 9 slide

### M6 — Programma di sicurezza e quadro normativo (45 slide)
- Bentornato e mappa dell'unità. Il programma di sicurezza dell’asset owner. — 4 slide
- Gli elementi del programma di sicurezza. — 4 slide
- Responsabilità di asset owner e fornitori. — 6 slide
- Parte 2-4 e parte 4-1 in sintesi. — 7 slide
- Il quadro normativo europeo. — 6 slide
- IEC 62443 e ISO/IEC 27001. — 10 slide
- Sintesi e passi successivi. Chiusura del corso e preparazione all'esame finale. — 8 slide

