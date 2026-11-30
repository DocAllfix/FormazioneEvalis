// Estrae il contenuto didattico dei corsi FAD-CYB-01/02 (IEC 62443) dagli HTML del committente.
// Motore: window.COURSE = { code, title, ore, examN, mods: [{ t, s: [{ k, ... }] }] } con
// k = c (contenuto, t + b in markdown leggero) · q (domanda di controllo, o[0] = corretta, e = spiegazione)
// · cls (classificazione items [testo, cat]) · ord (ordinamento: items nell'ordine giusto) · pick (selezione
// items [testo, vero/falso]) · test (pool del test di modulo, o[0] = corretta: la stessa banca fa l'esame finale).
// Scrive nel formato della fabbrica: _fonte/mNN.txt + _fonte/quiz.json + _fonte/attivita.json.
// NOTA DI PRODUZIONE e riferimenti in coda da produzione/<corso>/_fonte-note.json ({ tutti, mNN, legge: { mNN } }).
// Uso: node scripts/produzione/_estrai-fonte-cyb.mjs <file.html> <corso> <ore-modulo, es. "3 ore e 20">
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import vm from "node:vm";

const [file, corso, oreModulo] = process.argv.slice(2);
if (!file || !corso || !oreModulo) { console.error("Uso: _estrai-fonte-cyb.mjs <file.html> <corso> <ore-modulo>"); process.exit(2); }
const out = `produzione/${corso}/_fonte`;
mkdirSync(out, { recursive: true });

const html = readFileSync(file, "utf8");
const codice = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const muto = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => "" : muto),
  apply: () => muto, construct: () => muto, set: () => true,
});
const ctx = {
  console, document: muto, window: {}, navigator: muto, location: muto, history: muto,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  addEventListener() {}, setTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {},
  confirm: () => false, alert() {},
};
vm.createContext(ctx);
try { vm.runInContext(codice, ctx, { timeout: 10000 }); } catch { /* il DOM finto basta a leggere COURSE */ }
const C = ctx.window.COURSE;
if (!C?.mods) throw new Error("COURSE non trovato");

const pulito = (x) => String(x ?? "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").trim();
// markdown leggero del committente → testo: elenchi "- ", tabelle "|", note "!! ", titoletti "### "
function testo(b) {
  return String(b ?? "").trim().split("\n").map((r) => r.trim()).filter(Boolean).map((r) => {
    if (r.startsWith("|")) return r.split("|").slice(1, -1).map(pulito).join(" | ");
    if (r.startsWith("!! ")) return `Nota: ${pulito(r.slice(3))}`;
    if (r.startsWith("### ")) return `${pulito(r.slice(4))}:`;
    return pulito(r);
  }).join("\n");
}

const note = existsSync(`produzione/${corso}/_fonte-note.json`)
  ? JSON.parse(readFileSync(`produzione/${corso}/_fonte-note.json`, "utf8")) : {};
const checkpoint = [], esame = [], attivita = [];
C.mods.forEach((m, i) => {
  const mod = `m${String(i + 1).padStart(2, "0")}`;
  let txt = `# UNITÀ ${i + 1} — ${pulito(m.t)} (${oreModulo})\n\n`;
  const nota = [note.tutti, note[mod]].filter(Boolean).join("\n\n");
  if (nota) txt += `NOTA DI PRODUZIONE (da rispettare, non da dire in voce): ${nota}\n\n`;
  let sez = 0, k = 0;
  for (const s of m.s) {
    if (s.k === "c") {
      txt += `## SEZIONE ${++sez} — ${pulito(s.t)}\n\n### SCHERMATA ${++k} — ${pulito(s.t)} [slide ${sez}]\n${testo(s.b)}\n\n`;
    } else if (s.k === "q") {
      txt += `[STEP DI CONTROLLO DEL COMMITTENTE]${s.t ? ` ${pulito(s.t)}` : ""}\n${s.intro ? `Scenario: ${testo(s.intro)}\n` : ""}Domanda: ${pulito(s.q)}\n${s.o.map((o, j) => `- ${pulito(o)}${j === 0 ? " → CORRETTA" : ""}`).join("\n")}\nSpiegazione: ${pulito(s.e)}\n\n`;
      checkpoint.push({ modulo: mod, fonte: "step", dopoSlide: sez, ...(s.intro ? { scenario: testo(s.intro) } : {}), domanda: pulito(s.q), opzioni: s.o.map(pulito), corretta: 0, spiegazione: pulito(s.e) });
    } else if (s.k === "cls" || s.k === "ord" || s.k === "pick") {
      let sol;
      if (s.k === "cls") sol = s.items.map(([t, c]) => `- ${pulito(t)} → ${pulito(s.cats[c])}`).join("\n");
      else if (s.k === "ord") sol = s.items.map((t, j) => `${j + 1}. ${pulito(t)}`).join("\n");
      else sol = s.items.map(([t, v]) => `- ${pulito(t)} → ${v ? "SÌ" : "NO"}`).join("\n");
      txt += `[ESERCITAZIONE DEL COMMITTENTE] ${pulito(s.t)}\nConsegna: ${testo(s.intro)}\nSoluzione:\n${sol}\nCommento: ${pulito(s.e)}\n\n`;
      attivita.push({ modulo: mod, dopoSlide: sez, tipo: s.k, titolo: pulito(s.t), consegna: testo(s.intro), categorie: s.cats?.map(pulito), voci: s.items.map((x) => (Array.isArray(x) ? [pulito(x[0]), x[1]] : pulito(x))), commento: pulito(s.e) });
    } else if (s.k === "test") {
      for (const q of s.pool) {
        const d = { modulo: mod, domanda: pulito(q.q), opzioni: q.o.map(pulito), corretta: 0 };
        checkpoint.push({ ...d, fonte: "test" });
        esame.push(d);
      }
    } else throw new Error(`${mod}: tipo di slide sconosciuto ${s.k}`);
  }
  if (note.legge?.[mod]) txt += `## RIFERIMENTO (per la verifica dei riferimenti, NON una sezione da narrare né da leggere)\n\n${note.legge[mod].trim()}\n`;
  if (/\$\{|=>|function\(/.test(txt)) throw new Error(`${mod}: resta codice non renderizzato`);
  writeFileSync(`${out}/${mod}.txt`, txt);
  const parole = txt.split("## RIFERIMENTO")[0].split(/\s+/).length;
  console.log(`${mod}: ${pulito(m.t)} · ${sez} sezioni · ${parole} parole · step ${m.s.filter((s) => s.k === "q").length} · attività ${m.s.filter((s) => ["cls", "ord", "pick"].includes(s.k)).length} · test ${m.s.find((s) => s.k === "test")?.pool.length ?? 0}`);
});
writeFileSync(`${out}/quiz.json`, JSON.stringify({ parametri: { ore: C.ore, test: "soglia 0.75", esame: `${C.examN} estratte, soglia 0.75` }, checkpoint, esame }, null, 2) + "\n");
writeFileSync(`${out}/attivita.json`, JSON.stringify(attivita, null, 2) + "\n");
console.log(`${C.code}: step+test ${checkpoint.length} · domande d'esame ${esame.length} · attività ${attivita.length}`);
