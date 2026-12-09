// SCHEDA DI CATALOGO dei corsi IEC 62443 FAD-CYB-01 e FAD-CYB-02 (copia di _scheda-sa8000.ts) — descrizione, durata, categoria, copertina e
// programma modulo per modulo (dalla tabella di produzione/<corso>/struttura.md, la stessa del Word di
// approvazione, senza le voci di servizio «Presentazione del corso» e «Sintesi del Modulo»).
// Certificato ACCREDITATO CERTIS (attestato_solo_evalis = false): provvisorio a fine corso, poi lo staff carica il certificato dell'ente.
// NON tocca stato di pubblicazione né prezzi.
// Idempotente. Uso: npx tsx scripts/produzione/_scheda-cyb.ts <fadcyb01|fadcyb02> [--prod]
const corso = process.argv[2];
const prod = process.argv.includes("--prod");
const { config } = await import("dotenv");
config();
if (prod) process.env.DATABASE_URL = process.env.PROD_DATABASE_URL;
const { default: postgres } = await import("postgres");
const { readFileSync } = await import("node:fs");

const SCHEDE: Record<string, { slug: string; daSlug?: string; description: string; durationHours: number }> = {
  fadcyb01: {
    slug: "cybersecurity-industriale-secondo-la-iec-62443-fondamenti",
    description:
      "Il corso di base sulla sicurezza informatica dei sistemi di automazione e controllo industriale secondo la serie IEC 62443, per responsabili di impianto e di manutenzione, responsabili IT e OT, integratori, fornitori di automazione e consulenti: che cosa sono i sistemi IACS e perché l'OT è diverso dall'IT, come è organizzata la serie e chi fa che cosa (asset owner, integratore, fornitore di prodotto), difesa in profondità, zone, condotti e livelli di sicurezza, i sette requisiti fondamentali e i requisiti tecnici, la valutazione del rischio della parte 3-2, il programma di sicurezza e il quadro normativo. Un caso di studio guida tutto il percorso, con esercitazioni da provare sullo schermo, esame finale e certificato.",
    durationHours: 20,
  },
  fadcyb02: {
    slug: "cybersecurity-industriale-iec-62443-esercizio-e-manutenzione-della-sicurezza-ot",
    // il titolo supera gli 80 caratteri: l'ingest crea uno slug troncato, qui lo si sostituisce con uno leggibile
    daSlug: "cybersecurity-industriale-secondo-la-iec-62443-esercizio-e-manutenzione-della-si",
    description:
      "Il secondo corso sulla IEC 62443, dedicato alla sicurezza OT nella vita quotidiana dell'impianto (prerequisito: il corso sui fondamenti FAD-CYB-01): ruoli, inventario e baseline in esercizio, gestione di patch e vulnerabilità, hardening, account e accesso remoto, monitoraggio, registri di evento e rilevamento delle intrusioni, gestione degli incidenti, backup e ripristino, gestione delle modifiche, verifiche periodiche e miglioramento. Per responsabili di impianto, manutenzione, IT e OT, integratori e fornitori di servizi. Esercitazioni sul caso di studio da provare sullo schermo, esame finale e certificato.",
    durationHours: 16,
  },
};
const S = SCHEDE[corso];
if (!S) { console.error(`Uso: _scheda-231.ts <${Object.keys(SCHEDE).join("|")}> [--prod]`); process.exit(2); }

// programma: titolo del modulo e argomenti dalla tabella dello skeleton, senza le voci di servizio
const md = readFileSync(`produzione/${corso}/struttura.md`, "utf8");
const program = [...md.matchAll(/\|\s*M\d+\s*\|([^|]+)\|([^|]+)\|\s*\d+\s*min\s*\|\s*\d+\s*\|/g)].map((m) => {
  const argomenti = m[2].split(";").map((x) => x.trim())
    .filter((x) => x && !/^Benvenuto( nel corso)?$|^Riepilogo del corso$/i.test(x)).join("; ");
  return { title: m[1].trim(), summary: argomenti.charAt(0).toUpperCase() + argomenti.slice(1) + "." };
});

const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });
const [c] = await sql`select id, details from course where slug in (${S.slug}, ${S.daSlug ?? S.slug})`;
if (!c) { console.error(`corso ${S.slug} non trovato (${prod ? "PRODUZIONE" : "sviluppo"})`); process.exit(1); }
const details = { ...(c.details ?? {}), program };
await sql`update course set slug = ${S.slug}, description = ${S.description}, duration_hours = ${S.durationHours},
  category = ${"cybersecurity"}, image_url = ${`/covers/${corso}.webp`}, details = ${sql.json(details)},
  attestato_solo_evalis = false, updated_at = now()
  where id = ${c.id}`;
console.log(`scheda aggiornata (${prod ? "PRODUZIONE" : "sviluppo"}): ${S.slug} · ${program.length} moduli · certificato accreditato`);
await sql.end();
export {};
