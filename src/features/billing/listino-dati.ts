// LISTINO APPROVATO (27/07/2026) — UNICA fonte di verità per setup/verifica/fine-lancio.
// attivoCents = prezzo di LANCIO incassato oggi; listinoCents = prezzo UFFICIALE (barrato).
// A fine lancio (_fine-lancio.ts) attivo diventa = listino. Prezzi IVA esclusa (Stripe Tax).
// Regola bundle (approvata dal cliente): stessa % di sconto dei bundle ufficiali,
// ricalcolata sui prezzi di lancio (−10/−22/−17/−27/−30%).

// FINE DEL PREZZO DI LANCIO: A ROTAZIONE MENSILE (scelta commerciale dell'utente, 05/10/2026).
// L'offerta vale fino all'ultimo giorno del mese in corso alle 23:59:59 ora di Roma, poi riparte
// sul mese successivo: i prezzi NON salgono. La stessa funzione guida la scadenza in pagina e la
// guardia di _fine-lancio.ts (che quindi gira solo con --anticipa, se un giorno si decide di
// chiudere davvero il lancio).
export function fineLancio(ora: number = Date.now()): number {
  const parti = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Europe/Rome", hourCycle: "h23",
        year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
      }).formatToParts(t).map((x) => [x.type, Number(x.value)]),
    );
    return p as Record<string, number>;
  };
  const { year, month } = parti(ora);
  // ultimo secondo del mese come se Roma fosse UTC, poi si toglie lo scarto reale di Roma in quell'istante
  const comeUtc = Date.UTC(year, month, 1) - 1000;
  const r = parti(comeUtc);
  const scarto = Date.UTC(r.year, r.month - 1, r.day, r.hour, r.minute, r.second) - comeUtc;
  const fine = comeUtc - scarto;
  // PROROGA decisa dall'utente il 09/12/2026: da dicembre il lancio vale fino al 31/01/2027 (23:59:59 di Roma),
  // poi riprende la rotazione mensile.
  return ora >= PROROGA_DA && fine < PROROGA_FINO ? PROROGA_FINO : fine;
}
const PROROGA_DA = Date.parse("2026-11-30T23:00:00Z"); // 1 dicembre 2026, mezzanotte di Roma
const PROROGA_FINO = Date.parse("2027-01-31T22:59:59Z"); // 31 gennaio 2027, 23:59:59 di Roma

// scontoAzienda: sconto aziendale PROPRIO del corso, fisso dal 2° iscritto della stessa azienda, al
// posto della regola generale −20%/−30% (corsi privacy obbligatori, prezzi decisi dal committente).
export type CorsoListino = { slug: string; attivoCents: number; listinoCents: number; scontoAzienda?: 20 | 40 };
export type BundleListino = {
  slug: string;
  title: string;
  description: string;
  kind: "fixed" | "pick_one";
  attivoCents: number;
  listinoCents: number;
  included: string[]; // slug corsi
  eligible?: string[]; // slug corsi a scelta (solo pick_one)
};

const S = {
  s19011: "iso-19011-2026-auditor-di-sistemi-di-gestione",
  s9001: "auditor-lead-auditor-iso-9001-sistemi-di-gestione-per-la-qualita",
  s14001: "auditor-iso-14001",
  s45001: "auditor-iso-45001-salute-e-sicurezza-sul-lavoro",
  s22000: "auditor-iso-22000",
  s50001: "auditor-iso-50001",
  s39001: "auditor-iso-39001",
  s37001: "auditor-iso-37001",
  s27001: "auditor-iso-27001",
  s42001: "auditor-iso-42001",
  s9001v26: "auditor-lead-auditor-iso-9001-2026-sistemi-di-gestione-per-la-qualita",
  agg14001: "aggiornamento-lead-auditor-iso-14001-2026",
  agg9001: "aggiornamento-iso-9001-2026-dalla-2015-alla-2026",
  fadai01: "corso-claude-ai-operativo-fad-ai-01-base-16h",
  fadai02: "corso-claude-ai-avanzato-fad-ai-02-avanzato-24h",
  fadesg02: "esg-manager-uni-pdr-109-1",
  fadeen02: "energy-manager-esperto-in-gestione-dell-energia",
  fadpdr125: "parita-di-genere-uni-pdr-125-2022",
  fadpas24000: "pas-24000-2022-sistema-di-gestione-sociale",
  fadcfp01: "carbon-footprint-misurare-calcolare-e-ridurre-le-emissioni",
  fadpia01: "piastrellista-posatore-di-pavimenti-e-rivestimenti-ceramici",
  fadpriv01: "privacy-e-protezione-dei-dati-per-il-personale",
  fadpriv02: "aggiornamento-annuale-privacy-per-il-personale",
  fadpriv03: "privacy-per-manager-e-amministratori-di-sistema",
  fad23101: "modello-231-progettazione-implementazione-e-audit",
  fad23102: "formazione-231-per-il-personale-operativo",
  fad23103: "formazione-231-per-le-figure-apicali",
  fad23104: "organismo-di-vigilanza-231-ruolo-metodo-e-responsabilita",
  fadsa800002: "sa8000-2026-in-pratica-lo-standard-per-il-lavoro-dignitoso",
  fadpdr192: "conciliazione-vita-familiare-lavoro-uni-pdr-192-2026",
  fadcyb01: "cybersecurity-industriale-secondo-la-iec-62443-fondamenti",
  fadcyb02: "cybersecurity-industriale-iec-62443-esercizio-e-manutenzione-della-sicurezza-ot",
  // catalogo di dicembre 2026 e FAD-AI-04 (09/12/2026): slug da produzione/_pubblica-dic2026.json
  fad23105: "d-lgs-231-2001-modulo-monografico-reati-ambientali",
  fad23106: "d-lgs-231-2001-modulo-monografico-reati-in-materia-di-salute-e-sicurezza",
  fad23107: "d-lgs-231-2001-modulo-monografico-reati-tributari",
  fadac01: "prevenzione-della-corruzione-per-il-personale-iso-37001-2025",
  fadcyb03: "cyber-awareness-per-il-personale-sicurezza-informatica-nel-lavoro-di-tutti",
  fadwb01: "whistleblowing-per-il-personale-segnalare-in-sicurezza-d-lgs-24-2023",
  fadai03: "alfabetizzazione-in-materia-di-ia-per-il-personale-ai-act-articolo-4",
  fadwb02: "whistleblowing-il-gestore-del-canale-interno-di-segnalazione",
  fadaml01: "antiriciclaggio-obblighi-adeguata-verifica-e-segnalazione-per-soggetti",
  fadcbam01: "cbam-il-meccanismo-di-adeguamento-del-carbonio-alle-frontiere-per-chi-importa",
  fadcra01: "cyber-resilience-act-sicurezza-informatica-dei-prodotti-con-elementi-digitali",
  faddnsh01: "dnsh-e-cam-requisiti-ambientali-negli-interventi-finanziati-e-negli-appalti",
  faddora01: "dora-resilienza-operativa-digitale-del-settore-finanziario",
  fadecov01: "ecovadis-preparazione-alla-valutazione-di-sostenibilita",
  fadeudr01: "eudr-il-regolamento-europeo-sui-prodotti-a-deforestazione-zero",
  fadgri01: "gri-standards-bilancio-di-sostenibilita-indice-dei-contenuti",
  fadnis201: "nis2-per-gli-organi-di-amministrazione-e-direttivi-articolo-23-del-d-lgs-138",
  fadnis202: "nis2-per-il-punto-di-contatto-e-il-referente-csirt-ruoli-piattaforma-notifiche",
  fadesg03: "rendicontazione-di-sostenibilita-dopo-lomnibus-csrd-esrs-rivisti-e-standard",
  fadlca01: "lca-ed-epd-analisi-del-ciclo-di-vita-e-dichiarazione-ambientale-di-prodotto",
  fadrm01: "risk-manager-gestione-del-rischio-secondo-iso-31000",
  fadai1702101: "auditor-interno-iso-iec-17021-1-2015-organismi-di-certificazione-di-sistemi",
  fadai1702501: "auditor-interno-iso-iec-17025-2017-laboratori-di-prova-e-taratura",
  fadai3041501: "valutatore-interno-iso-30415-2021-diversita-e-inclusione",
  fadcyb04: "cybersecurity-industriale-secondo-la-iec-62443-valutazione-del-rischio",
  fadla1348501: "auditor-lead-auditor-iso-13485-2016-sistemi-di-gestione-per-la-qualita",
  fadla2000001: "auditor-lead-auditor-iso-iec-20000-1-sistemi-di-gestione-dei-servizi",
  fadla2230101: "auditor-lead-auditor-iso-22301-sistemi-di-gestione-per-la-continuita-operativa",
  fadla2770101: "auditor-lead-auditor-iso-iec-27701-2025-sistemi-di-gestione-delle-informazioni",
  fadla3730101: "auditor-lead-auditor-iso-37301-sistemi-di-gestione-per-la-compliance",
  fadla383401: "auditor-lead-auditor-iso-3834-e-en-1090-saldatura-e-strutture-metalliche",
  fadver1406401: "verificatore-di-gas-serra-iso-14064-1-iso-14067-e-iso-14064-3",
  fadetics01: "installatore-di-sistemi-di-isolamento-a-cappotto-uni-11716-e-uni-tr-11715",
  fadpit01: "pittore-e-decoratore-edile-uni-11704",
  fadsal01: "saldatore-processi-qualificazione-iso-9606-1-qualita-e-sicurezza",
  fadser01: "posatore-di-serramenti-posa-in-opera-secondo-la-serie-uni-11673",
  fadbank02: "impiegato-bancario-operatore-di-sportello-e-servizi-bancari",
  fadbim01: "esperto-bim-gestione-informativa-secondo-uni-en-iso-19650-e-uni-11337",
  fadpm01: "project-manager-gestione-dei-progetti-secondo-uni-iso-21502-e-uni-11648",
  fadval01: "valutatore-immobiliare-stima-del-valore-di-mercato-secondo-uni-11558-e-uni-11612",
  fadamm01: "amministratore-di-condominio-corso-di-formazione-iniziale-d-m-140-2014",
  fadai04: "claude-skill-plugin-e-connettori-installazione-e-gestione",
  fadas01: "en-9100-sistema-qualita-per-aviazione-spazio-e-difesa-requisiti-e-audit-interno",
  fadas02: "en-9110-sistema-qualita-per-le-organizzazioni-di-manutenzione-aeronautica",
  fadas03: "en-9120-sistema-qualita-per-i-distributori-del-settore-aerospaziale",
  fadauto01: "iatf-16949-sistema-qualita-automotive-requisiti-e-audit-interno",
  fadauto02: "core-tools-automotive-apqp-piano-di-controllo-fmea-ppap-msa-e-spc",
  fadauto03: "fmea-secondo-il-manuale-aiag-e-vda-progetto-e-processo",
  fadauto04: "apqp-e-ppap-pianificazione-della-qualita-e-approvazione-del-componente",
  fadlss01: "lean-six-sigma-green-belt-il-metodo-dmaic-dalla-definizione-al-controllo",
  fadai05: "chatgpt-operativo-usarlo-bene-nel-lavoro-di-ogni-giorno",
  fadai06: "chatgpt-avanzato-progetti-ricerca-approfondita-agenti-e-lavoro-in-squadra",
  fadai07: "microsoft-copilot-l-intelligenza-artificiale-dentro-microsoft-365",
  fadai08: "google-gemini-l-intelligenza-artificiale-nell-app-e-in-google-workspace",
  fadai09: "intelligenza-artificiale-per-auditor-iso-preparare-condurre-e-documentare",
  fadai10: "intelligenza-artificiale-per-commercialisti-studio-analisi-e-comunicazione",
  fadai11: "intelligenza-artificiale-per-responsabili-delle-risorse-umane-opportunita-limiti",
  fadai12: "intelligenza-artificiale-per-avvocati-ricerca-atti-e-riservatezza",
  fadai13: "intelligenza-artificiale-per-la-gestione-documentale-classificare-estrarre",
  fadai14: "intelligenza-artificiale-per-l-automazione-aziendale-scegliere-i-processi",
  fadfood01: "fssc-22000-versione-7-requisiti-dello-schema-e-audit-interno",
  fadfood02: "brcgs-food-safety-issue-9-requisiti-dello-standard-e-audit-interno",
  fadfood03: "ifs-food-versione-8-requisiti-punteggio-e-audit-interno",
  fadfood04: "food-fraud-e-food-defense-valutare-vulnerabilita-e-minacce",
  fadfood05: "tracciabilita-alimentare-obblighi-sistema-ritiro-e-richiamo",
  fadfood06: "gestione-degli-allergeni-dalla-materia-prima-all-informazione-al-consumatore",
  fadfood07: "haccp-per-operatori-del-settore-alimentare-igiene-buone-pratiche-e-autocontrollo",
  fadaud201: "auditor-di-seconda-parte-l-audit-ai-fornitori",
  fadbpm01: "gestione-dei-processi-aziendali-mappare-misurare-migliorare",
  fadedu01: "iso-21001-2025-sistemi-di-gestione-per-le-organizzazioni-di-istruzione",
  fadesgr01: "esg-reporting-specialist-raccogliere-calcolare-e-rendicontare-i-dati",
  fadfor01: "gestione-e-qualificazione-dei-fornitori",
  fadisr01: "iso-iec-27005-gestione-del-rischio-per-la-sicurezza-delle-informazioni",
  fadnc01: "gestione-delle-non-conformita",
  fadps01: "tecniche-di-problem-solving-pdca-8d-e-a3",
  fadpsi01: "iso-45003-gestire-i-rischi-psicosociali-nel-lavoro",
  fadrca01: "analisi-delle-cause-radice",
  fadcq01: "addetto-al-controllo-qualita-disegno-strumenti-di-misura-campionamento",
  fadfm01: "facility-manager-servizi-manutenzione-contratti-spazi-e-costi-degli-edifici",
  fadlog01: "responsabile-della-logistica-magazzino-scorte-trasporti-e-indicatori",
  fadmag01: "magazziniere-ricevimento-stoccaggio-prelievo-spedizione-e-inventario",
  fadman01: "manutentore-industriale-strategie-diagnosi-interventi-in-sicurezza-e-indicatori",
  fadmur01: "muratore-materiali-tracciamenti-murature-intonaci-e-sicurezza-in-cantiere",
  fadpul01: "addetto-alle-pulizie-professionali-prodotti-metodi-sicurezza-e-qualita",
  fadpul02: "responsabile-delle-imprese-di-pulizia-requisiti-preventivi-cantieri-e-qualita",
  fadrec01: "addetto-alla-reception-accoglienza-telefono-visitatori-riservatezza-ed-emergenze",
  fadseg01: "addetto-alla-segreteria-amministrativa-corrispondenza-archivio-documenti",
} as const;

export const CORSI: CorsoListino[] = [
  { slug: S.s19011, attivoCents: 34900, listinoCents: 34900 }, // corso d'ingresso: prezzo unico
  { slug: S.s9001, attivoCents: 49900, listinoCents: 64900 },
  { slug: S.s14001, attivoCents: 49900, listinoCents: 64900 },
  { slug: S.s45001, attivoCents: 49900, listinoCents: 64900 },
  { slug: S.s22000, attivoCents: 54900, listinoCents: 69900 },
  { slug: S.s50001, attivoCents: 54900, listinoCents: 69900 },
  { slug: S.s39001, attivoCents: 54900, listinoCents: 69900 },
  { slug: S.s37001, attivoCents: 59900, listinoCents: 74900 },
  { slug: S.s27001, attivoCents: 64900, listinoCents: 79900 },
  { slug: S.s42001, attivoCents: 74900, listinoCents: 89900 },
  { slug: S.agg14001, attivoCents: 17900, listinoCents: 17900 }, // aggiornamento 8h: prezzo unico
  // ISO 9001:2026 (sesta edizione). Stesso prezzo della 2015, che resta in catalogo e
  // acquistabile. NON ancora su Stripe e non ancora nei bundle: entrambe le cose sono
  // una decisione commerciale, da fare insieme alla pubblicazione dei due corsi.
  { slug: S.s9001v26, attivoCents: 49900, listinoCents: 64900 },
  { slug: S.agg9001, attivoCents: 17900, listinoCents: 17900 }, // aggiornamento 8h: prezzo unico
  { slug: S.fadai01, attivoCents: 39000, listinoCents: 49000 },
  { slug: S.fadai02, attivoCents: 59000, listinoCents: 79000 },
  // percorsi manageriali 40h (approvati 02/08): stesso prezzo per entrambi
  { slug: S.fadesg02, attivoCents: 35000, listinoCents: 45000 },
  { slug: S.fadeen02, attivoCents: 35000, listinoCents: 45000 },
  // parità di genere UNI/PdR 125 (8h, 05/10): 300 € con 549 € barrato
  { slug: S.fadpdr125, attivoCents: 30000, listinoCents: 54900 },
  // PAS 24000:2022 sistema di gestione sociale (24h, 13/10): 300 € con 549 € barrato
  { slug: S.fadpas24000, attivoCents: 30000, listinoCents: 54900 },
  // Carbon Footprint di organizzazione e di prodotto (24h, 13/10): 300 € con 549 € barrato
  { slug: S.fadcfp01, attivoCents: 30000, listinoCents: 54900 },
  // Piastrellista UNI 11493-1:2025 (40h, primo corso mestieri, 29/10): 500 € con 899 € barrato
  { slug: S.fadpia01, attivoCents: 50000, listinoCents: 89900 },
  // corsi privacy (15/10, prezzi del committente, nessun barrato). Aziende dal 2° dipendente:
  // 30 € per FAD-PRIV-01 (−40%) e 20 € per FAD-PRIV-02 (−20%); FAD-PRIV-03 con la regola generale.
  { slug: S.fadpriv01, attivoCents: 5000, listinoCents: 5000, scontoAzienda: 40 },
  { slug: S.fadpriv02, attivoCents: 2500, listinoCents: 2500, scontoAzienda: 20 },
  { slug: S.fadpriv03, attivoCents: 25000, listinoCents: 25000 },
  // corsi 231 (10/11, prezzi del committente, barrato col sistema solito ≈ +80%): Modello 231 40h
  // 500 € con 899 €; apicali e OdV 8h 200 € con 359 €; personale operativo 8h 100 € con 179 €.
  // Aziende: regola generale (−20% dal 2° dipendente, −30% dal 5°).
  { slug: S.fad23101, attivoCents: 50000, listinoCents: 89900 },
  { slug: S.fad23102, attivoCents: 10000, listinoCents: 17900 },
  { slug: S.fad23103, attivoCents: 20000, listinoCents: 35900 },
  { slug: S.fad23104, attivoCents: 20000, listinoCents: 35900 },
  // SA8000:2026 FAD-SA8000-02 (10/11, prezzo del committente 100 €, barrato come la 231-02: 179 €).
  { slug: S.fadsa800002, attivoCents: 10000, listinoCents: 17900 },
  { slug: S.fadpdr192, attivoCents: 25000, listinoCents: 44900 },
  // IEC 62443 FAD-CYB-01 (20h) e FAD-CYB-02 (16h): 30/11, prezzo del committente 300 €, barrato classico 549 €.
  { slug: S.fadcyb01, attivoCents: 30000, listinoCents: 54900 },
  { slug: S.fadcyb02, attivoCents: 30000, listinoCents: 54900 },
  // catalogo di dicembre 2026 (09/12/2026): prezzo = «prezzo suggerito» del Word del committente (EVALIS Academy - Nuovi corsi
  // FAD durate e prezzi, verificato riga per riga), barrato col sistema solito ≈ +80%. FAD-AI-04 come FAD-AI-03 (89/159).
  { slug: S.fad23105, attivoCents: 5900, listinoCents: 10900 }, // FAD-231-05
  { slug: S.fad23106, attivoCents: 5900, listinoCents: 10900 }, // FAD-231-06
  { slug: S.fad23107, attivoCents: 5900, listinoCents: 10900 }, // FAD-231-07
  { slug: S.fadac01, attivoCents: 3900, listinoCents: 6900 }, // FAD-AC-01
  { slug: S.fadcyb03, attivoCents: 3900, listinoCents: 6900 }, // FAD-CYB-03
  { slug: S.fadwb01, attivoCents: 3900, listinoCents: 6900 }, // FAD-WB-01
  { slug: S.fadai03, attivoCents: 8900, listinoCents: 15900 }, // FAD-AI-03
  { slug: S.fadwb02, attivoCents: 14900, listinoCents: 26900 }, // FAD-WB-02
  { slug: S.fadaml01, attivoCents: 12900, listinoCents: 22900 }, // FAD-AML-01
  { slug: S.fadcbam01, attivoCents: 12900, listinoCents: 22900 }, // FAD-CBAM-01
  { slug: S.fadcra01, attivoCents: 14900, listinoCents: 26900 }, // FAD-CRA-01
  { slug: S.faddnsh01, attivoCents: 12900, listinoCents: 22900 }, // FAD-DNSH-01
  { slug: S.faddora01, attivoCents: 14900, listinoCents: 26900 }, // FAD-DORA-01
  { slug: S.fadecov01, attivoCents: 12900, listinoCents: 22900 }, // FAD-ECOV-01
  { slug: S.fadeudr01, attivoCents: 12900, listinoCents: 22900 }, // FAD-EUDR-01
  { slug: S.fadgri01, attivoCents: 12900, listinoCents: 22900 }, // FAD-GRI-01
  { slug: S.fadnis201, attivoCents: 14900, listinoCents: 26900 }, // FAD-NIS2-01
  { slug: S.fadnis202, attivoCents: 14900, listinoCents: 26900 }, // FAD-NIS2-02
  { slug: S.fadesg03, attivoCents: 19900, listinoCents: 35900 }, // FAD-ESG-03
  { slug: S.fadlca01, attivoCents: 19900, listinoCents: 35900 }, // FAD-LCA-01
  { slug: S.fadrm01, attivoCents: 24900, listinoCents: 44900 }, // FAD-RM-01
  { slug: S.fadai1702101, attivoCents: 34900, listinoCents: 62900 }, // FAD-AI17021-01
  { slug: S.fadai1702501, attivoCents: 34900, listinoCents: 62900 }, // FAD-AI17025-01
  { slug: S.fadai3041501, attivoCents: 34900, listinoCents: 62900 }, // FAD-AI30415-01
  { slug: S.fadcyb04, attivoCents: 44900, listinoCents: 80900 }, // FAD-CYB-04
  { slug: S.fadla1348501, attivoCents: 64900, listinoCents: 116900 }, // FAD-LA13485-01
  { slug: S.fadla2000001, attivoCents: 59900, listinoCents: 107900 }, // FAD-LA20000-01
  { slug: S.fadla2230101, attivoCents: 59900, listinoCents: 107900 }, // FAD-LA22301-01
  { slug: S.fadla2770101, attivoCents: 59900, listinoCents: 107900 }, // FAD-LA27701-01
  { slug: S.fadla3730101, attivoCents: 59900, listinoCents: 107900 }, // FAD-LA37301-01
  { slug: S.fadla383401, attivoCents: 59900, listinoCents: 107900 }, // FAD-LA3834-01
  { slug: S.fadver1406401, attivoCents: 59900, listinoCents: 107900 }, // FAD-VER14064-01
  { slug: S.fadetics01, attivoCents: 34900, listinoCents: 62900 }, // FAD-ETICS-01
  { slug: S.fadpit01, attivoCents: 34900, listinoCents: 62900 }, // FAD-PIT-01
  { slug: S.fadsal01, attivoCents: 34900, listinoCents: 62900 }, // FAD-SAL-01
  { slug: S.fadser01, attivoCents: 34900, listinoCents: 62900 }, // FAD-SER-01
  { slug: S.fadbank02, attivoCents: 49000, listinoCents: 87900 }, // FAD-BANK-02
  { slug: S.fadbim01, attivoCents: 69000, listinoCents: 123900 }, // FAD-BIM-01
  { slug: S.fadpm01, attivoCents: 59000, listinoCents: 105900 }, // FAD-PM-01
  { slug: S.fadval01, attivoCents: 59000, listinoCents: 105900 }, // FAD-VAL-01
  { slug: S.fadamm01, attivoCents: 49000, listinoCents: 87900 }, // FAD-AMM-01
  { slug: S.fadai04, attivoCents: 8900, listinoCents: 15900 }, // FAD-AI-04
  // secondo lotto di dicembre 2026 (45 corsi, 21/12): «prezzo suggerito» del listino xlsx del committente, barrato col sistema solito ≈ +80%
  { slug: S.fadas01, attivoCents: 64900, listinoCents: 116900 }, // FAD-AS-01
  { slug: S.fadas02, attivoCents: 44900, listinoCents: 80900 }, // FAD-AS-02
  { slug: S.fadas03, attivoCents: 24900, listinoCents: 44900 }, // FAD-AS-03
  { slug: S.fadauto01, attivoCents: 64900, listinoCents: 116900 }, // FAD-AUTO-01
  { slug: S.fadauto02, attivoCents: 44900, listinoCents: 80900 }, // FAD-AUTO-02
  { slug: S.fadauto03, attivoCents: 24900, listinoCents: 44900 }, // FAD-AUTO-03
  { slug: S.fadauto04, attivoCents: 24900, listinoCents: 44900 }, // FAD-AUTO-04
  { slug: S.fadlss01, attivoCents: 69000, listinoCents: 123900 }, // FAD-LSS-01
  { slug: S.fadai05, attivoCents: 19900, listinoCents: 35900 }, // FAD-AI-05
  { slug: S.fadai06, attivoCents: 24900, listinoCents: 44900 }, // FAD-AI-06
  { slug: S.fadai07, attivoCents: 19900, listinoCents: 35900 }, // FAD-AI-07
  { slug: S.fadai08, attivoCents: 19900, listinoCents: 35900 }, // FAD-AI-08
  { slug: S.fadai09, attivoCents: 12900, listinoCents: 22900 }, // FAD-AI-09
  { slug: S.fadai10, attivoCents: 14900, listinoCents: 26900 }, // FAD-AI-10
  { slug: S.fadai11, attivoCents: 12900, listinoCents: 22900 }, // FAD-AI-11
  { slug: S.fadai12, attivoCents: 14900, listinoCents: 26900 }, // FAD-AI-12
  { slug: S.fadai13, attivoCents: 9900, listinoCents: 17900 }, // FAD-AI-13
  { slug: S.fadai14, attivoCents: 24900, listinoCents: 44900 }, // FAD-AI-14
  { slug: S.fadfood01, attivoCents: 39900, listinoCents: 71900 }, // FAD-FOOD-01
  { slug: S.fadfood02, attivoCents: 39900, listinoCents: 71900 }, // FAD-FOOD-02
  { slug: S.fadfood03, attivoCents: 39900, listinoCents: 71900 }, // FAD-FOOD-03
  { slug: S.fadfood04, attivoCents: 22900, listinoCents: 40900 }, // FAD-FOOD-04
  { slug: S.fadfood05, attivoCents: 8900, listinoCents: 15900 }, // FAD-FOOD-05
  { slug: S.fadfood06, attivoCents: 8900, listinoCents: 15900 }, // FAD-FOOD-06
  { slug: S.fadfood07, attivoCents: 5900, listinoCents: 10900 }, // FAD-FOOD-07
  { slug: S.fadaud201, attivoCents: 34900, listinoCents: 62900 }, // FAD-AUD2-01
  { slug: S.fadbpm01, attivoCents: 34900, listinoCents: 62900 }, // FAD-BPM-01
  { slug: S.fadedu01, attivoCents: 34900, listinoCents: 62900 }, // FAD-EDU-01
  { slug: S.fadesgr01, attivoCents: 59900, listinoCents: 107900 }, // FAD-ESGR-01
  { slug: S.fadfor01, attivoCents: 19900, listinoCents: 35900 }, // FAD-FOR-01
  { slug: S.fadisr01, attivoCents: 44900, listinoCents: 80900 }, // FAD-ISR-01
  { slug: S.fadnc01, attivoCents: 19900, listinoCents: 35900 }, // FAD-NC-01
  { slug: S.fadps01, attivoCents: 19900, listinoCents: 35900 }, // FAD-PS-01
  { slug: S.fadpsi01, attivoCents: 22900, listinoCents: 40900 }, // FAD-PSI-01
  { slug: S.fadrca01, attivoCents: 19900, listinoCents: 35900 }, // FAD-RCA-01
  { slug: S.fadcq01, attivoCents: 24900, listinoCents: 44900 }, // FAD-CQ-01
  { slug: S.fadfm01, attivoCents: 44900, listinoCents: 80900 }, // FAD-FM-01
  { slug: S.fadlog01, attivoCents: 44900, listinoCents: 80900 }, // FAD-LOG-01
  { slug: S.fadmag01, attivoCents: 24900, listinoCents: 44900 }, // FAD-MAG-01
  { slug: S.fadman01, attivoCents: 34900, listinoCents: 62900 }, // FAD-MAN-01
  { slug: S.fadmur01, attivoCents: 34900, listinoCents: 62900 }, // FAD-MUR-01
  { slug: S.fadpul01, attivoCents: 24900, listinoCents: 44900 }, // FAD-PUL-01
  { slug: S.fadpul02, attivoCents: 39900, listinoCents: 71900 }, // FAD-PUL-02
  { slug: S.fadrec01, attivoCents: 24900, listinoCents: 44900 }, // FAD-REC-01
  { slug: S.fadseg01, attivoCents: 24900, listinoCents: 44900 }, // FAD-SEG-01
];

// Nei pacchetti entra l'EDIZIONE CORRENTE di ogni norma: dalla 9001 è la 2026. La 2015 resta
// in catalogo e acquistabile da sola, ma non è quella che si consiglia a chi compra oggi.
// I pacchetti già venduti non cambiano: il provisioning crea le iscrizioni all'acquisto.
const LEAD_AUDITOR = [S.s9001v26, S.s14001, S.s45001, S.s22000, S.s50001, S.s39001, S.s37001, S.s27001, S.s42001];

export const BUNDLES: BundleListino[] = [
  {
    slug: "ingresso",
    title: "Pacchetto Ingresso",
    description: "ISO 19011 + un percorso Lead Auditor a scelta: la base dell'audit e la tua prima specializzazione.",
    kind: "pick_one",
    attivoCents: 74900,
    listinoCents: 89900,
    included: [S.s19011],
    eligible: LEAD_AUDITOR,
  },
  {
    slug: "qualita",
    title: "Pacchetto Qualità",
    description: "Il percorso completo per l'auditor dei sistemi di gestione: 19011, 9001:2026, 14001 e 45001.",
    kind: "fixed",
    attivoCents: 144000,
    listinoCents: 179000,
    included: [S.s19011, S.s9001v26, S.s14001, S.s45001],
  },
  {
    slug: "infosec",
    title: "Pacchetto Information Security",
    description: "Sicurezza delle informazioni e governance dell'IA: 19011, 27001 e 42001.",
    kind: "fixed",
    attivoCents: 144000,
    listinoCents: 169000,
    included: [S.s19011, S.s27001, S.s42001],
  },
  {
    slug: "master-auditor",
    title: "Master Auditor Evalis",
    description: "I 10 percorsi Auditor e Lead Auditor sui sistemi di gestione principali: ISO 19011 e Lead Auditor ISO 9001, 14001, 45001, 22000, 50001, 39001, 37001, 27001 e 42001, nell'edizione corrente di ogni norma.",
    kind: "fixed",
    attivoCents: 399000,
    listinoCents: 499000,
    included: [S.s19011, ...LEAD_AUDITOR], // SENZA aggiornamento 14001 (deciso)
  },
  {
    slug: "claude",
    title: "Bundle Claude Base + Avanzato",
    description: "I due corsi Claude AI: dall'uso operativo al prompt engineering e alle automazioni.",
    kind: "fixed",
    attivoCents: 69000,
    listinoCents: 89000,
    included: [S.fadai01, S.fadai02],
  },
];

/** Coupon sconto azienda (checkout corsi singoli): ID fissi, creati idempotenti dal setup. */
export const COUPONS_AZIENDA = [
  { id: "azienda-20", percentOff: 20, name: "Sconto azienda −20% (dal 2° iscritto)" },
  { id: "azienda-30", percentOff: 30, name: "Sconto azienda −30% (dal 5° iscritto)" },
  { id: "azienda-40", percentOff: 40, name: "Sconto azienda −40% (corsi privacy)" }, // Stripe: nome max 40 caratteri
];
