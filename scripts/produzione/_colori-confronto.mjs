// ANALISI per i colori di categoria (12/12/2026). Sola lettura sul DB di produzione.
// Per ogni corso pubblicato confronta, slide per slide, l'HTML in produzione con:
//   A) il file in slide-in/<corso>/ (ciò che abbiamo in locale);
//   B) una rigenerazione FRESCA da produzione/<corso>/_slide-src con il tema attuale del corso.
// Se B coincide con la produzione, rigenerare con un altro tema cambia SOLO i colori.
// Scrive il riepilogo in <out>/confronto.json; non tocca il DB né slide-in.
//
// Uso: node --env-file=.env scripts/produzione/_colori-confronto.mjs <cartella-scratch> [corso...]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import postgres from "postgres";

const [out, ...soli] = process.argv.slice(2);
if (!out) { console.error("Uso: _colori-confronto.mjs <cartella-scratch> [corso...]"); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const sql = postgres(process.env.PROD_DATABASE_URL, { max: 1 });

const righe = await sql`
  select c.slug, c.category, s.blocks
  from slide s join lesson l on l.id = s.lesson_id join module m on m.id = l.module_id join course c on c.id = m.course_id
  where c.status = 'published'`;
await sql.end();

// in produzione l'ingest salva solo la <section> della slide, senza l'involucro HTML
const sezione = (h) => (h.match(/<section[\s\S]*<\/section>/) ?? [h])[0];
const corsi = new Map(); // corso -> { slug, category, slide: Map(chiave -> html) }
let senzaChiave = 0;
for (const r of righe) {
  const html = (r.blocks ?? []).find((b) => b.type === "html")?.html ?? "";
  const k = html.match(/\b([a-z0-9]+)_m\d\d_s\d\d\d\b/);
  if (!k) { senzaChiave++; continue; }
  const corso = k[1];
  if (soli.length && !soli.includes(corso)) continue;
  const c = corsi.get(corso) ?? { slug: r.slug, category: r.category, slide: new Map() };
  c.slide.set(k[0], html);
  corsi.set(corso, c);
}

const risultato = [];
for (const [corso, c] of [...corsi].sort()) {
  const tutte = [...c.slide.values()].join("");
  const tema = tutte.includes("#0E7490") ? "navy" : "ambra";
  const rb = path.join(out, "rb", corso);
  fs.rmSync(rb, { recursive: true, force: true });
  const src = path.join("produzione", corso, "_slide-src");
  const files = fs.existsSync(src) ? fs.readdirSync(src).filter((f) => /-m\d\d-contenuti\.json$/.test(f)) : [];
  for (const f of files) {
    try { execFileSync("node", ["scripts/produzione/build-slide.mjs", path.join(src, f), "--out", rb, "--tema", tema], { stdio: "ignore" }); }
    catch { /* contato sotto come mancante */ }
  }
  const st = { corso, slug: c.slug, category: c.category, tema, prod: c.slide.size, locale_uguale: 0, locale_diverso: 0, locale_assente: 0, rigen_uguale: 0, rigen_diverso: 0, rigen_assente: 0, esempi_diversi: [] };
  for (const [k, html] of c.slide) {
    const loc = path.join("slide-in", corso, `${k}.html`);
    if (!fs.existsSync(loc)) st.locale_assente++; else if (sezione(fs.readFileSync(loc, "utf8")) === sezione(html)) st.locale_uguale++; else st.locale_diverso++;
    const nuovo = path.join(rb, `${k}.html`);
    if (!fs.existsSync(nuovo)) st.rigen_assente++;
    else if (sezione(fs.readFileSync(nuovo, "utf8")) === sezione(html)) st.rigen_uguale++;
    else { st.rigen_diverso++; if (st.esempi_diversi.length < 5) st.esempi_diversi.push(k); }
  }
  risultato.push(st);
  console.log(`${corso.padEnd(12)} ${tema.padEnd(5)} prod ${String(st.prod).padStart(4)} | locale = ${st.locale_uguale} ≠ ${st.locale_diverso} assenti ${st.locale_assente} | rigenerate = ${st.rigen_uguale} ≠ ${st.rigen_diverso} assenti ${st.rigen_assente}`);
}
fs.writeFileSync(path.join(out, "confronto.json"), JSON.stringify({ senzaChiave, risultato }, null, 1));
console.log(`\nslide senza chiave riconoscibile: ${senzaChiave}`);
