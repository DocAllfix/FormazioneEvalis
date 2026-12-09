// PUBBLICA i corsi del catalogo di dicembre 2026 e FAD-AI-04 (registro produzione/_pubblica-dic2026.json), 09/12/2026.
// Un corso si pubblica SOLO se ha: una sola copia, prezzo e barrato del registro, prezzo Stripe, categoria, copertina,
// descrizione e almeno una slide. Gli altri restano in bozza e si elencano. Prova a vuoto senza --scrivi.
// Uso: npx tsx scripts/produzione/_pubblica-dic.ts [--scrivi]
import postgres from "postgres";
import "dotenv/config";
import { readFileSync } from "node:fs";
const scrivi = process.argv.includes("--scrivi");
const sql = postgres(process.env.PROD_DATABASE_URL!, { prepare: false, max: 1 });
const REG = JSON.parse(readFileSync("produzione/_pubblica-dic2026.json", "utf8")) as Record<string, any>;
let ok = 0;
const fermi: string[] = [];
for (const [c, R] of Object.entries(REG)) {
  const r = await sql`select c.id, c.status, c.price_cents, c.list_price_cents, c.stripe_price_id, c.category, c.image_url, c.description,
      (select count(*)::int from slide s join lesson l on l.id = s.lesson_id join module m on m.id = l.module_id where m.course_id = c.id) slide
    from course c where c.organization_id is null and (c.slug = ${R.slug} or c.title = ${R.titolo})`;
  const x = r[0];
  const motivi = [
    r.length !== 1 && `${r.length} copie`,
    x && x.price_cents !== R.attivo * 100 && "prezzo",
    x && x.list_price_cents !== R.barrato * 100 && "barrato",
    x && !x.stripe_price_id && "Stripe",
    x && x.category !== R.categoria && "categoria",
    x && !x.image_url && "copertina",
    x && !x.description && "descrizione",
    x && x.slide < 1 && "slide",
  ].filter(Boolean);
  if (!x || motivi.length) { fermi.push(`${c} (${motivi.join(", ") || "assente"})`); continue; }
  if (scrivi && x.status !== "published") await sql`update course set status = 'published', updated_at = now() where id = ${x.id}`;
  ok++;
  console.log(`${c.padEnd(14)} ${x.slide} slide · ${x.price_cents / 100}/${x.list_price_cents / 100} € · ${scrivi ? "PUBBLICATO" : "pronto"}`);
}
console.log(`\n${ok} corsi ${scrivi ? "pubblicati" : "pronti"} · fermi ${fermi.length}: ${fermi.join(" · ")}`);
await sql.end();
