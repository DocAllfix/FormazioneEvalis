// RICOLORAZIONE DELLE COPERTINE FATTE A MANO dei corsi Auditor ISO generati in blu (12/12/2026).
// Le due slide di copertina di ogni corso (senza chiave <corso>_mNN_sNNN) non nascono da build-slide:
// si ricolorano con la corrispondenza ESATTA ricavata dalle copertine ambra già pubblicate (stessa
// struttura, 21 e 15 colori, corrispondenza uno a uno verificata su 14001 ↔ 27001).
// Stesse protezioni di _ricolora.mjs: tolti i colori la slide resta identica, copia di sicurezza,
// prova a vuoto senza --scrivi.
// Uso: node --env-file=.env scripts/produzione/_ricolora-copertine.mjs (--prod|--dev) --backup <file.json> [--scrivi]
import fs from "node:fs";
import postgres from "postgres";

const argv = process.argv.slice(2);
const prod = argv.includes("--prod"), dev = argv.includes("--dev");
if (prod === dev) { console.error("Indicare --prod oppure --dev"); process.exit(2); }
const scrivi = argv.includes("--scrivi");
const backup = argv[argv.indexOf("--backup") + 1];
if (!argv.includes("--backup") || !backup) { console.error("Indicare --backup <file.json>"); process.exit(2); }
const sql = postgres(prod ? process.env.PROD_DATABASE_URL : process.env.DATABASE_URL, { max: 1 });

const MAPPA = { // navy → ambra, come nelle copertine ambra pubblicate
  "#15293C": "#231A12", "#34D3C0": "#EA580C", "#8FA3B4": "#A0917B", "#EAF1F5": "#F4EDE1", "#C7D5E0": "#E6DCCB",
  "rgba(52,211,192,.18)": "rgba(234,88,12,.20)", "rgba(220,232,240,.16)": "rgba(230,220,203,.16)",
};
const COLORE_RE = /#[0-9A-Fa-f]{6}\b|rgba?\([^)]*\)/g;
const norm = (h) => h.replace(COLORE_RE, "C");

const righe = await sql`
  select s.id, s.blocks, c.slug from slide s join lesson l on l.id = s.lesson_id join module m on m.id = l.module_id join course c on c.id = m.course_id
  where c.status = 'published' and c.category = 'auditor'`;
const da = [];
for (const r of righe) {
  const html = r.blocks.find((b) => b.type === "html")?.html ?? "";
  if (/\b[a-z0-9]+_m\d\d_s\d\d\d\b/.test(html) || !html.includes("#15293C")) continue;
  const sconosciuti = (html.match(COLORE_RE) ?? []).filter((c) => !(c.toUpperCase() in MAPPA) && !(c in MAPPA) && c !== "rgba(0,0,0,0)");
  if (sconosciuti.length) { console.log(`ESCLUSA ${r.slug} ${r.id}: colori senza corrispondenza ${[...new Set(sconosciuti)]}`); continue; }
  const nuovo = html.replace(COLORE_RE, (c) => MAPPA[c.toUpperCase()] ?? MAPPA[c] ?? c);
  if (norm(nuovo) !== norm(html)) { console.log(`ESCLUSA ${r.id}: cambierebbe il contenuto`); continue; }
  da.push({ r, nuovo });
  console.log(`${r.slug.padEnd(22)} ${r.id.slice(0, 8)} → ambra`);
}
if (scrivi) {
  if (!fs.existsSync(backup)) fs.writeFileSync(backup, JSON.stringify(da.map(({ r }) => ({ id: r.id, blocks: r.blocks }))));
  await sql.begin(async (tx) => { for (const { r, nuovo } of da) await tx`update slide set blocks = ${tx.json(r.blocks.map((b) => (b.type === "html" ? { ...b, html: nuovo } : b)))} where id = ${r.id}`; });
}
console.log(`${prod ? "PRODUZIONE" : "sviluppo"}${scrivi ? "" : " — PROVA A VUOTO"}: ${da.length} copertine ${scrivi ? "ricolorate" : "da ricolorare"}`);
await sql.end();
