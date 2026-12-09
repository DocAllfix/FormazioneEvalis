// Copie nate da un ingest ripetuto (09/12/2026): per ogni corso del registro di pubblicazione tiene la copia con la
// scheda (slug finale) e CANCELLA le altre, solo se in bozza e senza iscrizioni. Elenca chi non ha ancora la copia buona.
// Uso: npx tsx scripts/produzione/_copie-dic.ts [--prod] [--cancella]
import postgres from "postgres";
import "dotenv/config";
import { readFileSync } from "node:fs";
const prod = process.argv.includes("--prod"), cancella = process.argv.includes("--cancella");
const sql = postgres((prod ? process.env.PROD_DATABASE_URL : process.env.DEV_DATABASE_URL)!, { prepare: false, max: 1 });
const REG = JSON.parse(readFileSync("produzione/_pubblica-dic2026.json", "utf8")) as Record<string, { titolo: string; slug: string }>;
const mancano: string[] = [];
for (const [c, R] of Object.entries(REG)) {
  const r = await sql`select c.id, c.slug, c.status, (select count(*)::int from enrollment e where e.course_id = c.id) iscritti
    from course c where c.organization_id is null and (c.title = ${R.titolo} or c.slug = ${R.slug}) order by c.created_at`;
  const buona = r.find((x) => x.slug === R.slug);
  if (!buona) mancano.push(c);
  for (const x of r) {
    if (x === buona) continue;
    if (!buona) continue; // senza copia buona non si tocca niente: la scheda la sistemerà
    if (x.status !== "draft" || x.iscritti > 0) { console.log(`${c}: copia ${x.id} NON cancellata (${x.status}, ${x.iscritti} iscritti)`); continue; }
    if (cancella) await sql`delete from course where id = ${x.id}`;
    console.log(`${c}: copia ${x.id} ${cancella ? "CANCELLATA" : "da cancellare"}`);
  }
}
console.log(`${prod ? "PRODUZIONE" : "sviluppo"} · corsi senza copia buona (${mancano.length}): ${mancano.join(" ")}`);
await sql.end();
