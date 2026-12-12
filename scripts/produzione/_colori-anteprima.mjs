// ANTEPRIMA E CONTROLLO DEI COLORI DI CATEGORIA (12/12/2026). Non tocca DB né slide-in.
//
// 1. Sceglie una slide VERA per ogni tipo di layout (e la variante scura, dove esiste) dai
//    sorgenti produzione/<corso>/_slide-src.
// 2. La genera con build-slide.mjs in ognuno degli 8 temi di categoria.
// 3. In un browser vero: screenshot della slide, e CONTROLLO DI LEGGIBILITÀ su ogni testo
//    (colore del testo contro il fondo effettivo sotto di lui, soglia 4,5 per il testo normale e
//    3 per il testo grande ≥ 24px o ≥ 18,7px in grassetto), più l'altezza della slide, che deve
//    restare identica a quella del tema originale (stessa impaginazione).
// 4. Scrive <out>/anteprima.json e le immagini <out>/img/<layout>-<tema>.webp.
//
// Con --tutte <corso…> il controllo di leggibilità e di altezza gira su TUTTE le slide dei corsi
// indicati, nel tema della loro categoria, senza screenshot.
//
// Uso: node scripts/produzione/_colori-anteprima.mjs <out> [--tutte corso:tema corso:tema …]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const [out, ...resto] = process.argv.slice(2);
if (!out) { console.error("Uso: _colori-anteprima.mjs <out> [--tutte corso:tema …]"); process.exit(2); }
const TEMI = ["ambra", "navy", "compliance", "privacy", "manageriale", "sociale", "ai", "mestieri"];
const tutte = resto[0] === "--tutte" ? resto.slice(1).map((x) => x.split(":")) : null;
fs.mkdirSync(path.join(out, "img"), { recursive: true });

const leggi = (f) => { try { const j = JSON.parse(fs.readFileSync(f, "utf8")); return Array.isArray(j) ? j : j.slides ?? j.slide ?? []; } catch { return []; } };
const moduli = (c) => { const d = path.join("produzione", c, "_slide-src"); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => /-m\d\d-contenuti\.json$/.test(f)).map((f) => path.join(d, f)) : []; };
const temaOriginale = (c) => { // il tema con cui il corso è stato generato: si legge dalle slide locali
  const d = path.join("slide-in", c); if (!fs.existsSync(d)) return "ambra";
  const f = fs.readdirSync(d).find((x) => x.endsWith(".html")); return f && fs.readFileSync(path.join(d, f), "utf8").includes("#15293C") ? "navy" : "ambra";
};
const genera = (src, tema, dir) => execFileSync("node", ["scripts/produzione/build-slide.mjs", src, "--out", dir, "--tema", tema], { stdio: "ignore" });

// ---------- controllo nel browser ----------
const CONTROLLO = () => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lin = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const sopra = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const fondo = (el) => { // compone i fondi dal più esterno al più interno
    const catena = []; for (let e = el; e; e = e.parentElement) catena.push(e);
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (const e of catena.reverse()) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) bg = sopra(c, bg); }
    return bg;
  };
  const sec = document.querySelector("section");
  const problemi = []; let testi = 0, minimo = 99;
  for (const el of sec.querySelectorAll("*")) {
    const proprio = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!proprio) continue;
    const st = getComputedStyle(el); if (st.visibility === "hidden" || st.display === "none" || +st.opacity === 0) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const bg = fondo(el); const fg = sopra(parse(st.color), bg);
    const [a, b] = [L(fg), L(bg)].sort((x, y) => y - x); const cr = (a + 0.05) / (b + 0.05);
    const px = parseFloat(st.fontSize), grande = px >= 24 || (px >= 18.66 && +st.fontWeight >= 600);
    const soglia = grande ? 3 : 4.5; testi++; minimo = Math.min(minimo, cr);
    if (cr < soglia) problemi.push({ testo: el.textContent.trim().slice(0, 60), contrasto: +cr.toFixed(2), soglia, px, colore: st.color });
  }
  return { altezza: Math.round(sec.getBoundingClientRect().height), testi, minimo: +minimo.toFixed(2), problemi };
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const misura = async (file, foto) => {
  await page.goto("file://" + path.resolve(file).replace(/\\/g, "/"));
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(CONTROLLO);
  if (foto) { const png = await page.locator("section").screenshot(); await sharp(png).resize({ width: 640 }).webp({ quality: 80 }).toFile(foto); }
  return r;
};

if (tutte) {
  // ---------- controllo totale su corsi interi ----------
  const esito = [];
  for (const [corso, tema] of tutte) {
    const orig = temaOriginale(corso);
    const dO = path.join(out, "tutte", corso, orig), dN = path.join(out, "tutte", corso, tema);
    for (const src of moduli(corso)) { genera(src, orig, dO); genera(src, tema, dN); }
    let n = 0, problemi = [], altezzaDiversa = [];
    for (const f of fs.readdirSync(dN).filter((x) => x.endsWith(".html")).sort()) {
      const a = await misura(path.join(dO, f)), b = await misura(path.join(dN, f)); n++;
      if (a.altezza !== b.altezza) altezzaDiversa.push(`${f} ${a.altezza}→${b.altezza}`);
      // conta solo i problemi NUOVI: un testo che era già sotto soglia nel tema originale è segnalato a parte
      const giaPrima = new Set(a.problemi.map((p) => p.testo));
      for (const p of b.problemi) problemi.push({ slide: f.replace(".html", ""), nuovo: !giaPrima.has(p.testo), ...p });
    }
    esito.push({ corso, da: orig, a: tema, slide: n, altezzaDiversa, problemi });
    console.log(`${corso.padEnd(13)} ${orig}→${tema.padEnd(11)} ${String(n).padStart(4)} slide · altezza diversa ${altezzaDiversa.length} · testi sotto soglia ${problemi.filter((p) => p.nuovo).length} nuovi, ${problemi.filter((p) => !p.nuovo).length} già presenti`);
  }
  fs.writeFileSync(path.join(out, "controllo-totale.json"), JSON.stringify(esito, null, 1));
} else {
  // ---------- anteprima: una slide per tipo ----------
  const esempi = new Map(); // tipo -> { corso, src, id }
  const ordine = fs.readdirSync("produzione").filter((c) => moduli(c).length).sort();
  for (const c of ordine) for (const src of moduli(c)) for (const s of leggi(src)) {
    const tipo = s.layout + (s.dark ? " (scura)" : "");
    if (!esempi.has(tipo)) esempi.set(tipo, { corso: c, src, id: s.id });
  }
  const righe = [];
  for (const [tipo, e] of [...esempi].sort()) {
    const riga = { tipo, corso: e.corso, id: e.id, temi: {} };
    for (const t of TEMI) {
      const dir = path.join(out, "gen", t, e.corso);
      if (!fs.existsSync(path.join(dir, `${e.id}.html`))) genera(e.src, t, dir);
      const nome = `${tipo.replace(/\W+/g, "-")}-${t}.webp`;
      riga.temi[t] = { img: `img/${nome}`, ...(await misura(path.join(dir, `${e.id}.html`), path.join(out, "img", nome))) };
    }
    const h = new Set(Object.values(riga.temi).map((x) => x.altezza));
    riga.altezzaUguale = h.size === 1;
    righe.push(riga);
    console.log(`${tipo.padEnd(22)} ${e.id.padEnd(22)} altezza uguale: ${riga.altezzaUguale ? "sì" : "NO " + [...h]} · sotto soglia: ${TEMI.map((t) => riga.temi[t].problemi.length).join("/")}`);
  }
  fs.writeFileSync(path.join(out, "anteprima.json"), JSON.stringify(righe, null, 1));
}
await browser.close();
