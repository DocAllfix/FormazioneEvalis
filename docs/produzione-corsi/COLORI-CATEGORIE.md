# Colori delle categorie

Riferimento per slide, copertine e sito. Deciso il 12/12/2026, scelta finale dell'utente dopo due giri di confronto visivo. **Fonte unica:** `scripts/produzione/_temi-categoria.mjs`; questo documento ne è una fotografia: se cambia il file, si rigenera la tabella.

## Regola

- Ogni categoria del catalogo ha **un colore**, e ogni corso prende quello della sua categoria: slide, copertina, sfondo di riserva sul sito.
- Ogni categoria sta in una **famiglia di colore diversa**: l'occhio raggruppa per famiglia, non per sfumatura. **Niente rossi:** nelle slide il rosso significa «attenzione».
- L'**arancione resta il marchio**: logo, menu, pulsanti di acquisto e prezzi restano arancioni su tutto il sito.
- Una categoria nuova riusa il colore della categoria più vicina per argomento: oltre otto colori l'occhio non li distingue più.

## Corso nuovo

```
node scripts/produzione/build-slide.mjs produzione/<c>/_slide-src/<c>-mNN-contenuti.json --out slide-in/<c> --tema <tema>
node scripts/produzione/build-cover-catalogo.mjs <c>    # categoria letta da produzione/_categorie-corsi.json: aggiungere il corso
```

| Categoria | `--tema` | Colore |
|---|---|---|
| Auditor ISO | `ambra` | Ambra `#EA580C` |
| Compliance | `compliance` | Blu cobalto `#2E4FB8` |
| Privacy | `privacy` | Prugna `#86367E` |
| Cybersecurity | `navy` | Blu petrolio `#0E7490` |
| Energia e sostenibilità | `manageriale` | Verde bosco `#2D7A4B` |
| Sociale | `sociale` | Senape `#7A5F00` |
| Intelligenza Artificiale | `ai` | Viola `#6544C4` |
| Mestieri e professioni | `mestieri` | Oliva `#5F6B1E` |

## Palette ruolo per ruolo

| Ruolo | Ambra | Blu cobalto | Prugna | Blu petrolio | Verde bosco | Senape | Viola | Oliva |
|---|---|---|---|---|---|---|---|---|
| accento su chiaro | `#EA580C` | `#2E4FB8` | `#86367E` | `#0E7490` | `#2D7A4B` | `#7A5F00` | `#6544C4` | `#5F6B1E` |
| accento su scuro | `#EA580C` | `#9DB4F5` | `#E7A1DE` | `#34D3C0` | `#7BD9A0` | `#E9C64A` | `#BBA6F7` | `#C9D67A` |
| fondo chiaro | `#F8F4EC` | `#F3F4F7` | `#F7F3F6` | `#EEF2F5` | `#F1F6F3` | `#F6F4F0` | `#F4F4F8` | `#F4F5F1` |
| fondo scuro | `#231A12` | `#1A1F2E` | `#271426` | `#15293C` | `#082213` | `#2E2A26` | `#1E1940` | `#1E2210` |
| titoli | `#241C13` | `#171D2B` | `#2A1528` | `#142A3E` | `#082414` | `#261C01` | `#1D1932` | `#1C2004` |
| testo | `#3B3226` | `#2D3441` | `#402C3E` | `#33475B` | `#213A2A` | `#3C3319` | `#333048` | `#32371D` |
| testo secondario | `#7A6C58` | `#5C626F` | `#6F5B6C` | `#6B7E90` | `#506757` | `#6A614B` | `#625F76` | `#5F644D` |
| bordi | `#E6DCCB` | `#DBDDE2` | `#E2DBE1` | `#DCE4EA` | `#D7E0DA` | `#E0DDD5` | `#DDDCE5` | `#DCDED6` |

Ambra e blu petrolio sono i due temi storici di `build-slide.mjs`, rimasti identici. Gli altri sei hanno i neutri ricavati in modo uniforme (luminosità dell'ambra, tinta della categoria), un fondo scuro scelto a mano perché si distingua dagli altri, e i testi piccoli regolati per superare la soglia di leggibilità 4,5.

## Controlli quando si cambia un colore

1. `node scripts/produzione/_temi-categoria.mjs`: contrasti di ogni coppia testo/fondo; i sei temi nuovi devono restare a zero sotto soglia.
2. `node scripts/produzione/_colori-anteprima.mjs <cartella>`: una slide vera per ognuno dei 25 tipi, in tutti i temi, con leggibilità misurata nel browser e altezza invariata.
3. `node scripts/produzione/_prova-interattive.mjs` sui moduli con esercizi e calcolatori.

## Ricolorare slide già pubblicate

`node --env-file=.env scripts/produzione/_ricolora.mjs (--prod|--dev) --backup <cartella> [--categoria <id>] [--scrivi]` rigenera nel tema della categoria e scrive **solo** se, tolti i colori, la slide è identica a quella pubblicata (copia di sicurezza prima; ripristino con `--ripristina <file>`). Poi `_populate-slide-ratio.ts` e `_verify-all-slides.ts`. Le due copertine-slide fatte a mano dei corsi Auditor: `_ricolora-copertine.mjs`.
