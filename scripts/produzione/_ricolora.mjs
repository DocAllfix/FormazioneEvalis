// RICOLORAZIONE DI CATEGORIA (12/12/2026) — sostituisce l'HTML delle slide già pubblicate con la
// stessa slide rigenerata nel tema della categoria del corso. Cambiano SOLO i colori.
//
// Tre protezioni:
//  1. CONTROLLO «SOLO COLORI»: tolti i codici colore (#rrggbb, rgb/rgba), la slide nuova deve essere
//     IDENTICA carattere per carattere a quella pubblicata. Se c'è anche un solo testo, una misura o
//     un attributo diverso la slide è ESCLUSA e non si tocca (succede alle slide con correzioni locali
//     non ancora pubblicate e a quelle fatte a mano).
//  2. COPIA DI SICUREZZA: prima di scrivere, salva {id, blocks} di ogni slide del corso in
//     <backup>/<corso>.json. Il ripristino è `--ripristina <file>`.
//  3. PROVA A VUOTO di default: scrive solo con --scrivi. Ogni corso in una transazione.
// Tocca solo il campo html del blocco: il `ratio` resta e va ricalcolato dopo con
// _populate-slide-ratio.ts (poi _verify-all-slides.ts), come a ogni sostituzione di HTML.
//
// Uso: node --env-file=.env scripts/produzione/_ricolora.mjs (--prod|--dev) --backup <cartella>
//        [--categoria <id>…] [--corsi <corso>…] [--scrivi]
//      node --env-file=.env scripts/produzione/_ricolora.mjs (--prod|--dev) --ripristina <file.json> [--scrivi]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import postgres from "postgres";

const argv = process.argv.slice(2);
const flag = (f) => argv.includes(f);
const lista = (f) => { const i = argv.indexOf(f); if (i === -1) return []; const out = []; for (let j = i + 1; j < argv.length && !argv[j].startsWith("--"); j++) out.push(argv[j]); return out; };
const valore = (f) => lista(f)[0];
const prod = flag("--prod"), dev = flag("--dev");
if (prod === dev) { console.error("Indicare --prod oppure --dev"); process.exit(2); }
const url = prod ? process.env.PROD_DATABASE_URL : process.env.DATABASE_URL;
const scrivi = flag("--scrivi");
const sql = postgres(url, { max: 1 });
const DOVE = prod ? "PRODUZIONE" : "sviluppo";

// ---------- ripristino ----------
const ripristino = valore("--ripristina");
if (ripristino) {
  const righe = JSON.parse(fs.readFileSync(ripristino, "utf8"));
  console.log(`${DOVE}: ripristino di ${righe.length} slide da ${ripristino}${scrivi ? "" : " (PROVA A VUOTO)"}`);
  if (scrivi) await sql.begin(async (tx) => { for (const r of righe) await tx`update slide set blocks = ${tx.json(r.blocks)} where id = ${r.id}`; });
  await sql.end(); process.exit(0);
}

const backup = valore("--backup");
if (!backup) { console.error("Indicare --backup <cartella>"); process.exit(2); }
fs.mkdirSync(backup, { recursive: true });
const categorie = lista("--categoria"), soloCorsi = lista("--corsi");
const TEMA = (cat) => ({ auditor: "ambra", cybersecurity: "navy" }[cat] ?? cat);
const completoDi = (h) => /^<!DOCTYPE/i.test(h.trimStart());
const sezione = (h) => (h.match(/<section[\s\S]*<\/section>/) ?? [null])[0];
// ogni colore, in qualunque forma (#rrggbb, rgb, rgba), diventa lo stesso segnaposto
const COLORE_RE = /#[0-9A-Fa-f]{6}\b|rgba?\([^)]*\)/g;
const senzaColori = (h) => h.replace(COLORE_RE, "COLORE");
const BUILD = path.join(backup, "_build");

const righe = await sql`
  select s.id, s.blocks, c.id as course_id, c.slug, c.category
  from slide s join lesson l on l.id = s.lesson_id join module m on m.id = l.module_id join course c on c.id = m.course_id
  where c.status = 'published'`;

const corsi = new Map(); // corso -> { courseId, category, slide: [] }
for (const r of righe) {
  const html = (r.blocks ?? []).find((b) => b.type === "html")?.html ?? "";
  const k = html.match(/\b([a-z0-9]+)_m\d\d_s\d\d\d\b/);
  if (!k) continue; // slide fatte a mano senza chiave: fuori da questo giro
  const corso = k[1];
  const c = corsi.get(corso) ?? { courseId: r.course_id, slug: r.slug, category: r.category, slide: [] };
  c.slide.push({ id: r.id, chiave: k[0], blocks: r.blocks, html });
  corsi.set(corso, c);
}

let totScritte = 0, totEscluse = 0, totUguali = 0, trasferiti = 0, dallOriginale = 0;
const riepilogo = [];
for (const [corso, c] of [...corsi].sort()) {
  if (categorie.length && !categorie.includes(c.category)) continue;
  if (soloCorsi.length && !soloCorsi.includes(corso)) continue;
  const tema = TEMA(c.category);
  const giaNelTema = tema === "navy" ? c.slide.some((s) => s.html.includes("#15293C")) : tema === "ambra" ? !c.slide.some((s) => s.html.includes("#15293C")) : false;
  if (giaNelTema) continue; // corso già generato nel colore della sua categoria

  // rigenera tutti i moduli nel tema della categoria, in una cartella propria (slide-in non si tocca)
  const out = path.join(BUILD, corso);
  fs.rmSync(out, { recursive: true, force: true });
  const src = path.join("produzione", corso, "_slide-src");
  for (const f of fs.readdirSync(src).filter((x) => /-m\d\d-contenuti\.json$/.test(x)))
    execFileSync("node", ["scripts/produzione/build-slide.mjs", path.join(src, f), "--out", out, "--tema", tema], { stdio: "ignore" });

  // sorgenti ORIGINALI conservati prima delle correzioni in sospeso (_slide-src/_prima-rifai): sono
  // quelli da cui è nata la slide pubblicata, quindi si usano per le slide che altrimenti sarebbero escluse
  const prima = path.join(src, "_prima-rifai"), outPrima = path.join(BUILD, corso + "_prima");
  fs.rmSync(outPrima, { recursive: true, force: true });
  if (fs.existsSync(prima)) for (const f of fs.readdirSync(prima).filter((x) => /-m\d\d-contenuti\.json$/.test(x)))
    execFileSync("node", ["scripts/produzione/build-slide.mjs", path.join(prima, f), "--out", outPrima, "--tema", tema], { stdio: "ignore" });

  const daScrivere = [], escluse = [];
  for (const s of c.slide) {
    const filePrima = path.join(outPrima, `${s.chiave}.html`);
    const leggiForma = (f) => (fs.existsSync(f) ? (completoDi(s.html) ? fs.readFileSync(f, "utf8") : sezione(fs.readFileSync(f, "utf8"))) : null);
    const daPrima = leggiForma(filePrima);
    const file = daPrima && senzaColori(daPrima) === senzaColori(s.html) ? filePrima : path.join(out, `${s.chiave}.html`);
    if (file === filePrima) dallOriginale++;
    // la slide si riscrive nella STESSA forma in cui è salvata: di norma solo la <section>, ma alcune
    // (ingest più vecchi) hanno l'involucro HTML completo
    const completo = /^<!DOCTYPE/i.test(s.html.trimStart());
    const nuovo = fs.existsSync(file) ? (completo ? fs.readFileSync(file, "utf8") : sezione(fs.readFileSync(file, "utf8"))) : null;
    if (!nuovo) { escluse.push(`${s.chiave}: non rigenerata`); continue; }
    if (senzaColori(nuovo) !== senzaColori(s.html)) {
      // la rigenerata ha anche correzioni di testo non ancora pubblicate: si tiene la slide PUBBLICATA
      // e le si trasferiscono solo i colori, uno per uno nello stesso ordine. Solo se il numero di
      // colori coincide; il risultato, tolti i colori, è per costruzione identico alla pubblicata.
      const vecchi = s.html.match(COLORE_RE) ?? [], nuovi = nuovo.match(COLORE_RE) ?? [];
      if (vecchi.length !== nuovi.length) { escluse.push(`${s.chiave}: contenuto diverso e colori non allineabili (${vecchi.length}/${nuovi.length})`); continue; }
      let i = 0; const trasferito = s.html.replace(COLORE_RE, () => nuovi[i++]);
      if (senzaColori(trasferito) !== senzaColori(s.html)) { escluse.push(`${s.chiave}: trasferimento dei colori non riuscito`); continue; }
      trasferiti++;
      if (trasferito !== s.html) daScrivere.push({ s, nuovo: trasferito });
      continue;
    }
    if (nuovo === s.html) { totUguali++; continue; }
    daScrivere.push({ s, nuovo });
  }
  // copia di sicurezza di TUTTE le slide del corso, prima di qualunque scrittura
  const fileBackup = path.join(backup, `${corso}.json`);
  if (scrivi && !fs.existsSync(fileBackup)) fs.writeFileSync(fileBackup, JSON.stringify(c.slide.map((s) => ({ id: s.id, blocks: s.blocks }))));
  if (scrivi && daScrivere.length) {
    await sql.begin(async (tx) => {
      for (const { s, nuovo } of daScrivere) {
        const blocchi = s.blocks.map((b) => (b.type === "html" ? { ...b, html: nuovo } : b));
        await tx`update slide set blocks = ${tx.json(blocchi)} where id = ${s.id}`;
      }
    });
  }
  totScritte += daScrivere.length; totEscluse += escluse.length;
  riepilogo.push({ corso, category: c.category, tema, slide: c.slide.length, ricolorate: daScrivere.length, escluse });
  console.log(`${corso.padEnd(13)} ${c.category.padEnd(13)} → ${tema.padEnd(11)} slide ${String(c.slide.length).padStart(4)} · ricolorate ${String(daScrivere.length).padStart(4)} · escluse ${escluse.length}`);
}
fs.writeFileSync(path.join(backup, `riepilogo-${scrivi ? "scrittura" : "prova"}-${Date.now()}.json`), JSON.stringify(riepilogo, null, 1));
console.log(`\n${DOVE}${scrivi ? "" : " — PROVA A VUOTO, niente scritto"}: ${totScritte} slide ${scrivi ? "ricolorate" : "da ricolorare"}, ${totEscluse} escluse, ${totUguali} già uguali; di quelle con correzioni in sospeso, ${trasferiti} ricolorate trasferendo solo i colori; ${dallOriginale} rigenerate dai sorgenti originali.`);
await sql.end();
