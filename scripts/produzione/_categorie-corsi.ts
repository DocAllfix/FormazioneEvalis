// Riassegna course.category secondo le categorie del catalogo (src/features/catalog/categorie.ts), 09/12/2026.
// Regola per slug: la prima che combacia vince. I corsi senza regola restano come sono (e si elencano).
// Uso: npx tsx --env-file=.env scripts/produzione/_categorie-corsi.ts [--prod] [--scrivi]
import postgres from "postgres";

const prod = process.argv.includes("--prod");
const scrivi = process.argv.includes("--scrivi");
const url = prod ? process.env.PROD_DATABASE_URL : process.env.DEV_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) { console.error("URL del database mancante"); process.exit(1); }

export const REGOLE: [RegExp, string][] = [
  [/privacy|gdpr/, "privacy"],
  [/231|anticorruzion|prevenzione-della-corruzione|whistleblowing|antiriciclaggio|risk-manager/, "compliance"],
  [/62443|nis2|dora|cyber/, "cybersecurity"],
  [/parita-di-genere|pdr-125|sa8000|conciliazione|pdr-192|pas-24000/, "sociale"],
  [/^esg|energy|carbon|cbam|dnsh|ecovadis|eudr|gri-|omnibus|rendicontazione|lca|epd/, "manageriale"],
  [/claude|intelligenza-artificiale|alfabetizzazione/, "ai"],
  [/auditor|lead-auditor|iso-19011|verificatore|valutatore-interno|aggiornamento-iso|aggiornamento-lead/, "auditor"],
  [/piastrellista|saldatore|serramenti|cappotto|pittore|bancario|sportello|bim|project-manager|valutatore-immobiliare|condominio/, "mestieri"],
];

const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });
const corsi = await sql`select id, slug, category, status from course where slug is not null and organization_id is null order by slug`;
let cambi = 0;
for (const c of corsi) {
  const nuova = REGOLE.find(([re]) => re.test(c.slug))?.[1];
  if (!nuova) { console.log(`  ? senza regola: ${c.slug} (${c.category})`); continue; }
  if (nuova === c.category) continue;
  cambi++;
  console.log(`  ${String(c.category).padEnd(12)} → ${nuova.padEnd(13)} ${c.status.padEnd(9)} ${c.slug}`);
  if (scrivi) await sql`update course set category = ${nuova}, updated_at = now() where id = ${c.id}`;
}
console.log(`${prod ? "PRODUZIONE" : "SVILUPPO"}: ${corsi.length} corsi · ${cambi} da cambiare · ${scrivi ? "SCRITTO" : "prova a vuoto (--scrivi per applicare)"}`);
await sql.end();
