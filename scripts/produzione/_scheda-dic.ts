// SCHEDA DI CATALOGO dei corsi del catalogo di dicembre 2026 e di FAD-AI-04 (09/12/2026), da
// produzione/_pubblica-dic2026.json (slug, ore, categoria, certificato) e produzione/<corso>/_scheda.json (descrizione).
// Programma modulo per modulo dalla tabella di struttura.md, come le altre schede. Trova il corso per titolo
// (l'ingest crea lo slug dal titolo, troncato a 80 caratteri) o per slug finale. NON tocca stato né prezzi.
// Idempotente. Uso: npx tsx scripts/produzione/_scheda-dic.ts <corso> [--prod]
const corso = process.argv[2];
const prod = process.argv.includes("--prod");
const { config } = await import("dotenv");
config();
const url = prod ? process.env.PROD_DATABASE_URL : process.env.DEV_DATABASE_URL;
const { default: postgres } = await import("postgres");
const { readFileSync } = await import("node:fs");

const tutti = JSON.parse(readFileSync("produzione/_pubblica-dic2026.json", "utf8"));
const S = tutti[corso];
if (!S || !url) { console.error(`Uso: _scheda-dic.ts <corso> [--prod] (corso nel registro di pubblicazione, URL del database)`); process.exit(2); }
const { description } = JSON.parse(readFileSync(`produzione/${corso}/_scheda.json`, "utf8"));

const md = readFileSync(`produzione/${corso}/struttura.md`, "utf8");
const program = [...md.matchAll(/\|\s*M\d+\s*\|([^|]+)\|([^|]+)\|\s*\d+\s*min\s*\|\s*\d+\s*\|/g)].map((m) => {
  const argomenti = m[2].split(";").map((x) => x.trim())
    .filter((x) => x && !/^Benvenuto( nel corso)?$|^Riepilogo del corso$/i.test(x)).join("; ");
  return { title: m[1].trim(), summary: argomenti.charAt(0).toUpperCase() + argomenti.slice(1) + "." };
});

const sql = postgres(url, { prepare: false, max: 1 });
const righe = await sql`select id, details from course where organization_id is null and (slug = ${S.slug} or title = ${S.titolo})`;
if (righe.length !== 1) { console.error(`${corso}: trovati ${righe.length} corsi (${prod ? "PRODUZIONE" : "sviluppo"})`); process.exit(1); }
const [c] = righe;
const details = { ...(c.details ?? {}), program };
await sql`update course set slug = ${S.slug}, description = ${description}, duration_hours = ${S.ore},
  category = ${S.categoria}, image_url = ${`/covers/${corso}.webp`}, details = ${sql.json(details)},
  attestato_solo_evalis = ${S.attestatoSoloEvalis}, updated_at = now()
  where id = ${c.id}`;
console.log(`scheda (${prod ? "PRODUZIONE" : "sviluppo"}): ${corso} ${S.slug} · ${S.categoria} · ${program.length} moduli · ${S.attestatoSoloEvalis ? "solo attestato EVALIS" : "certificato accreditato"} · id ${c.id}`);
await sql.end();
export {};
