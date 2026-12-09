// Rete di sicurezza: ogni corso del registro di pubblicazione (titolo o slug) trovato PUBBLICATO va in bozza,
// e le copie nate da un ingest ripetuto si elencano. Uso: npx tsx scripts/produzione/_bozza-sweep.ts [--prod]
import postgres from "postgres";
import "dotenv/config";
import { readFileSync } from "node:fs";
const prod = process.argv.includes("--prod");
const sql = postgres((prod ? process.env.PROD_DATABASE_URL : process.env.DEV_DATABASE_URL)!, { prepare: false, max: 1 });
const REG = JSON.parse(readFileSync("produzione/_pubblica-dic2026.json", "utf8")) as Record<string, { titolo: string; slug: string }>;
for (const [c, R] of Object.entries(REG)) {
  const r = await sql`select id, slug, status from course where organization_id is null and (title = ${R.titolo} or slug = ${R.slug}) order by created_at`;
  for (const x of r) if (x.status === "published") { await sql`update course set status = 'draft' where id = ${x.id}`; console.log(`${c}: ${x.id} pubblicato → bozza`); }
  if (r.length > 1) console.log(`${c}: ${r.length} copie ${r.map((x) => `${String(x.id).slice(0, 8)}(${x.slug === R.slug ? "scheda" : "grezzo"})`).join(" ")}`);
}
console.log(`${prod ? "PRODUZIONE" : "sviluppo"}: controllo fatto`);
await sql.end();
