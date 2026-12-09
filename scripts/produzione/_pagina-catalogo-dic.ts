// PAGINA DI CONTROLLO del catalogo di dicembre 2026 e di FAD-AI-04 (09/12/2026): per ogni corso, come lo vede il
// catalogo (copertina, titolo, categoria, prezzo e barrato, ore, certificato, descrizione) e i numeri che dicono se è
// completo (slide, clip su Stream, minuti reali sul monte ore, quiz, stato). Più 3 slide vere e un fotogramma
// dell'avatar preso dalla clip su R2. Un solo HTML con le immagini incorporate. Sola lettura del database.
// Uso: npx tsx scripts/produzione/_pagina-catalogo-dic.ts [--prod] <file.html>
import "dotenv/config";
import postgres from "postgres";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { chromium } from "playwright";

const prod = process.argv.includes("--prod");
const out = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "catalogo-dic.html";
const url = prod ? process.env.PROD_DATABASE_URL! : process.env.DEV_DATABASE_URL!;
const sql = postgres(url, { prepare: false, max: 1 });
const REG = JSON.parse(readFileSync("produzione/_pubblica-dic2026.json", "utf8")) as Record<string, any>;
const ETICHETTE: Record<string, string> = { auditor: "Auditor ISO", compliance: "Compliance", privacy: "Privacy", cybersecurity: "Cybersecurity",
  manageriale: "Energia e sostenibilità", sociale: "Sociale", ai: "Intelligenza Artificiale", mestieri: "Mestieri e professioni" };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const euro = (c: number | null) => (c == null ? "—" : `${(c / 100).toLocaleString("it-IT")} €`);

const env = { ...process.env, RCLONE_CONFIG_R2_TYPE: "s3", RCLONE_CONFIG_R2_PROVIDER: "Cloudflare",
  RCLONE_CONFIG_R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID, RCLONE_CONFIG_R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  RCLONE_CONFIG_R2_ENDPOINT: process.env.R2_ENDPOINT, RCLONE_S3_NO_CHECK_BUCKET: "true" } as NodeJS.ProcessEnv;
const tmp = mkdtempSync(path.join(os.tmpdir(), "catdic-"));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1660, height: 1000 } });

async function slideJpg(c: string, id: string): Promise<string> {
  const f = path.resolve(`slide-in/${c}/${id}.html`);
  if (!existsSync(f)) return "";
  await page.goto("file:///" + f.replace(/\\/g, "/"), { waitUntil: "load" });
  await page.waitForTimeout(300);
  // ritaglio sulla slide vera (il primo elemento del documento), non sulla finestra con il bordo vuoto
  const r = await page.evaluate(() => { const e = document.body.firstElementChild as HTMLElement | null; const b = (e ?? document.body).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
  const clip = r.width > 50 && r.height > 50 ? { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.min(r.width, 1660), height: Math.min(r.height, 1000) } : undefined;
  const b = await page.screenshot({ type: "jpeg", quality: 60, clip });
  return `data:image/jpeg;base64,${b.toString("base64")}`;
}
function avatarJpg(c: string, id: string, sec: number): string {
  try {
    const link = execFileSync("rclone", ["link", `r2:${process.env.R2_BUCKET}/avatar-clips/${c}/${id}.mp4`, "--expire", "1h"], { env, encoding: "utf8" }).trim();
    const f = path.join(tmp, `${c}.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(sec), "-i", link, "-frames:v", "1", "-vf", "scale=220:220", "-q:v", "5", f]);
    return `data:image/jpeg;base64,${readFileSync(f).toString("base64")}`;
  } catch { return ""; }
}

const schede: string[] = [];
let ok = 0;
for (const [c, R] of Object.entries(REG)) {
  const [row] = await sql`select id, title, slug, status, category, price_cents, list_price_cents, duration_hours, required_minutes,
      image_url, attestato_solo_evalis, description, stripe_price_id from course where organization_id is null and slug = ${R.slug}`;
  const cop = existsSync(`produzione/${c}/copioni.json`) ? JSON.parse(readFileSync(`produzione/${c}/copioni.json`, "utf8")) : null;
  const am = existsSync(`produzione/${c}/audio-map.json`) ? JSON.parse(readFileSync(`produzione/${c}/audio-map.json`, "utf8")) : {};
  const cm = existsSync(`produzione/${c}/clip-map.json`) ? JSON.parse(readFileSync(`produzione/${c}/clip-map.json`, "utf8")) : {};
  const ids = Object.keys(am).filter((k) => !k.startsWith("_")).sort();
  const minuti = ids.reduce((s, k) => s + am[k].duration, 0) / 60;
  const suStream = ids.filter((k) => cm[k]?.uid).length;
  const html = ids.filter((k) => existsSync(`slide-in/${c}/${k}.html`)).length;
  let lezioni = 0, slideDb = 0, quiz = 0;
  if (row) {
    [{ n: lezioni }] = await sql`select count(*)::int n from lesson l join module m on m.id = l.module_id where m.course_id = ${row.id}`;
    [{ n: slideDb }] = await sql`select count(*)::int n from slide s join lesson l on l.id = s.lesson_id join module m on m.id = l.module_id where m.course_id = ${row.id}`.catch(() => [{ n: -1 }]);
    [{ n: quiz }] = await sql`select count(*)::int n from quiz q where q.course_id = ${row.id}`.catch(() => [{ n: -1 }]);
  }
  const controlli: [string, boolean][] = [
    ["in produzione", !!row],
    ["in bozza (non ancora visibile)", row?.status === "draft"],
    [`slide ${html}/${ids.length} HTML`, ids.length > 0 && html === ids.length],
    [`clip su Stream ${suStream}/${ids.length}`, ids.length > 0 && suStream === ids.length],
    [`minuti reali ${minuti.toFixed(0)} su ${(R.ore * 60)} richiesti`, minuti >= R.ore * 60],
    [`categoria ${ETICHETTE[row?.category] ?? row?.category ?? "—"}`, row?.category === R.categoria],
    [`prezzo ${euro(row?.price_cents)} (Word ${R.attivo} €)`, row?.price_cents === R.attivo * 100],
    [`barrato ${euro(row?.list_price_cents)}`, row?.list_price_cents === R.barrato * 100],
    ["prezzo su Stripe", !!row?.stripe_price_id],
    ["copertina", !!row?.image_url && existsSync(`public${row.image_url}`)],
  ];
  const tuttoOk = controlli.every(([, v]) => v);
  if (tuttoOk) ok++;
  const campione = ids.length ? [ids[1] ?? ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 2] ?? ids[0]] : [];
  const imgs = [];
  for (const id of campione) imgs.push(`<figure><img src="${await slideJpg(c, id)}" alt=""><figcaption>${esc(id)}</figcaption></figure>`);
  const mezzo = campione[1];
  const av = mezzo ? avatarJpg(c, mezzo, Math.min(60, (am[mezzo]?.duration ?? 60) / 2)) : "";
  const cover = row?.image_url && existsSync(`public${row.image_url}`) ? `data:image/webp;base64,${readFileSync(`public${row.image_url}`).toString("base64")}` : "";
  schede.push(`<section class="corso ${tuttoOk ? "ok" : "ko"}" id="${c}">
    <div class="testa">${cover ? `<img class="cover" src="${cover}" alt="">` : ""}
      <div class="info"><span class="cat">${esc(ETICHETTE[R.categoria])}</span><h2>${esc(row?.title ?? R.titolo)}</h2>
      <p class="meta">${esc(R.codice)} · ${R.ore} ore · ${R.attestatoSoloEvalis ? "attestato EVALIS" : "certificato accreditato CERTIS"} ·
        <b>${euro(row?.price_cents)}</b> <s>${euro(row?.list_price_cents)}</s> · ${lezioni} lezioni · ${slideDb} slide nel DB · ${quiz} quiz</p>
      <p class="desc">${esc(row?.description)}</p></div>
      ${av ? `<img class="avatar" src="${av}" alt="avatar">` : ""}</div>
    <ul class="ck">${controlli.map(([t, v]) => `<li class="${v ? "si" : "no"}">${v ? "✓" : "✗"} ${esc(t)}</li>`).join("")}</ul>
    <div class="slide">${imgs.join("")}</div></section>`);
  console.log(`${c.padEnd(14)} ${tuttoOk ? "OK" : "DA GUARDARE"} ${controlli.filter(([, v]) => !v).map(([t]) => t).join(" | ")}`);
}
await browser.close(); rmSync(tmp, { recursive: true, force: true }); await sql.end();
const nav = Object.keys(REG).map((c) => `<a href="#${c}">${c}</a>`).join("");
writeFileSync(out, `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Controllo catalogo dicembre 2026</title><style>
:root{--bg:#FBF7F1;--fg:#1F1A17;--mu:#6B625B;--ac:#EA580C;--li:#E8DFD4;--ca:#fff;--ok:#15803D;--ko:#B91C1C}
body{margin:0;padding:24px 16px;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1180px;margin:auto}
h1{font-size:26px;margin:0}nav{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 24px}nav a{font-size:12px;color:var(--fg);border:1px solid var(--li);border-radius:14px;padding:2px 8px;text-decoration:none}
.corso{background:var(--ca);border:1px solid var(--li);border-left:6px solid var(--ok);border-radius:10px;padding:16px;margin:16px 0}.corso.ko{border-left-color:var(--ko)}
.testa{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}.cover{width:220px;border-radius:8px}.avatar{width:140px;border-radius:8px}.info{flex:1;min-width:260px}
.cat{font-size:12px;color:var(--ac);font-weight:600;text-transform:uppercase;letter-spacing:.08em}h2{font-size:19px;margin:4px 0}.meta{color:var(--mu);font-size:13px;margin:0}.desc{font-size:14px;margin:8px 0 0}
s{color:var(--mu)}.ck{display:flex;flex-wrap:wrap;gap:4px 14px;list-style:none;padding:0;margin:12px 0;font-size:13px}.si{color:var(--ok)}.no{color:var(--ko);font-weight:600}
.slide{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.slide img{width:100%;border:1px solid var(--li);border-radius:6px}figure{margin:0}figcaption{font-size:11px;color:var(--mu)}
@media(max-width:700px){.slide{grid-template-columns:1fr}}</style><main><h1>Controllo catalogo dicembre 2026</h1>
<p>${ok} corsi su ${Object.keys(REG).length} con tutti i controlli verdi · ${prod ? "database di PRODUZIONE" : "database di sviluppo"} · ${new Date().toLocaleString("it-IT")}</p>
<nav>${nav}</nav>${schede.join("\n")}</main></html>`);
console.log(`\n${ok}/${Object.keys(REG).length} completi · pagina ${out}`);
process.exit(0);
