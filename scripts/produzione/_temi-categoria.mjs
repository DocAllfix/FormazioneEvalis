// TEMI DI CATEGORIA (proposta 12/12/2026) — ricava le palette complete, ruolo per ruolo, dei
// colori di categoria del catalogo. Ambra (Auditor ISO) e Blu petrolio (Cybersecurity) restano
// ESATTAMENTE quelli di build-slide.mjs. Gli altri sei si ottengono dalla struttura del tema
// petrolio (neutri appena tinti) con la luminosità dell'ambra ruolo per ruolo, ruotati sulla tinta
// della categoria (OKLCH), con accento e accento-su-scuro scelti a mano.
// Controlla il contrasto di ogni coppia testo/fondo che il generatore usa davvero e lo stampa.
//
// Uso: node scripts/produzione/_temi-categoria.mjs [--json <file>]

// ---------- OKLCH <-> sRGB ----------
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const delin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklch(h) {
  const [r, g, b] = hex2rgb(h).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}
function fromOklch(L, C, H) {
  const tryC = (c) => {
    const a = c * Math.cos((H * Math.PI) / 180), b = c * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  let c = C, rgb = tryC(c);
  while (rgb.some((v) => v < -1e-4 || v > 1 + 1e-4) && c > 0) { c -= 0.002; rgb = tryC(c); } // dentro il gamut
  return "#" + rgb.map((v) => Math.round(Math.min(1, Math.max(0, delin(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
const lum = (h) => { const [r, g, b] = hex2rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrasto = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------- temi di partenza (copiati da build-slide.mjs) ----------
export const AMBRA = {
  cream: "#F8F4EC", dark: "#231A12", ink: "#241C13", body: "#3B3226", accent: "#EA580C", accentDark: "#EA580C",
  taupe: "#8A7B66", taupe2: "#A0917B", muted: "#7A6C58", card: "#FFFDF9", line: "#E6DCCB",
  onDarkText: "#E6DCCB", onDarkMuted: "#A0917B", onDarkLine: "rgba(230,220,203,.18)", headOnDark: "#F4EDE1", refOnDark: "#8A7860",
  serie: ["#EA580C", "#8A7B66", "#C7A06A", "#3B3226", "#F0A06A", "#A0917B"],
  rampa: ["#231A12", "#6B3414", "#EA580C", "#F2AC7A", "#F7D9C1"],
};
export const NAVY = {
  cream: "#EEF2F5", dark: "#15293C", ink: "#142A3E", body: "#33475B", accent: "#0E7490", accentDark: "#34D3C0",
  taupe: "#8496A6", taupe2: "#8FA3B4", muted: "#6B7E90", card: "#FFFFFF", line: "#DCE4EA",
  onDarkText: "#C7D5E0", onDarkMuted: "#8FA3B4", onDarkLine: "rgba(220,232,240,.16)", headOnDark: "#EAF1F5", refOnDark: "#6E829A",
  serie: ["#0E7490", "#8FB0C4", "#15293C", "#6B7E90", "#34D3C0", "#33475B"],
  rampa: ["#15293C", "#1F4E6B", "#0E7490", "#86BACB", "#CFE3EA"],
};

// ---------- i sei temi nuovi: tinta dei neutri + accenti ----------
// hue = tinta dei neutri (sfondo, testo, bordi); accent su chiaro; accentDark per numeri e
// titoli sui fondi scuri; mid = tinta intermedia per grafici e piramidi.
const NUOVI = {
  // 12/12: ogni categoria in una FAMIGLIA di colore diversa (l'occhio raggruppa per famiglia, non per
  // sfumatura): blu istituzionale scartato (troppo vicino al petrolio), lampone→senape (troppo
  // vicino alla prugna). Poi scelti dall'utente su confronto visivo: compliance blu cobalto (con fondo
  // scuro grafite-blu, non navy, per non somigliare al petrolio) e mestieri oliva. Niente rossi: il rosso è «attenzione».
  compliance: { nome: "Blu cobalto", hue: 266, croma: 0.6, scuro: "#1A1F2E", accent: "#2E4FB8", accentDark: "#9DB4F5", mid: "#8CA4E6" },
  privacy: { nome: "Prugna", hue: 330, accent: "#86367E", accentDark: "#E7A1DE", mid: "#CE8AC6" },
  manageriale: { nome: "Verde bosco", hue: 155, accent: "#2D7A4B", accentDark: "#7BD9A0", mid: "#86C9A0" },
  sociale: { nome: "Senape", hue: 89, scuro: "#2E2A26", accent: "#7A5F00", accentDark: "#E9C64A", mid: "#D4B04A" },
  ai: { nome: "Viola", hue: 290, scuro: "#1E1940", accent: "#6544C4", accentDark: "#BBA6F7", mid: "#AE9AEB" },
  mestieri: { nome: "Oliva", hue: 118, scuro: "#1E2210", accent: "#5F6B1E", accentDark: "#C9D67A", mid: "#A8B45E" },
};

const RUOLI_NEUTRI = ["cream", "dark", "ink", "body", "taupe", "taupe2", "muted", "line", "onDarkText", "onDarkMuted", "headOnDark", "refOnDark"];
function deriva(def) {
  const t = { card: "#FFFFFF", accent: def.accent, accentDark: def.accentDark };
  // luminosità dall'ambra (il tema con il testo secondario più leggibile), saturazione dal petrolio
  // (neutri appena tinti, mai colorati), tinta della categoria
  // croma < 1 = neutri più grigi (ardesia, per non somigliare al petrolio); scuro = fondo delle slide
  // scure scelto a mano, perché i fondi quasi neri si distinguono solo se hanno una tinta propria
  for (const r of RUOLI_NEUTRI) { const [L] = toOklch(AMBRA[r]); const [, C] = toOklch(NAVY[r]); t[r] = fromOklch(L, C * (def.croma ?? 1), def.hue); }
  if (def.scuro) t.dark = def.scuro;
  // testi piccoli (riferimenti, numeri di modulo, piè di pagina): si scuriscono o schiariscono
  // quanto basta per la soglia 4,5 sul loro fondo, senza toccare la tinta. taupe2 serve sia sul
  // chiaro sia sullo scuro (piè di pagina): si prende la luminosità che rende massimo il peggiore.
  const regola = (ruolo, fondi) => {
    // la luminosità PIÙ VICINA all'originale che supera tutte le soglie; se nessuna le supera
    // tutte (taupe2: chiaro e scuro insieme), quella che rende massimo il caso peggiore
    const [L0, C, H] = toOklch(t[ruolo]); let vicina = null, dist = 9, migliore = t[ruolo], voto = -1;
    for (let L = 0.3; L <= 0.9; L += 0.0025) {
      const c = fromOklch(L, C, H); const v = Math.min(...fondi.map(([f, min]) => contrasto(c, t[f]) / min));
      if (v >= 1 && Math.abs(L - L0) < dist) { dist = Math.abs(L - L0); vicina = c; }
      if (v > voto) { voto = v; migliore = c; }
    }
    t[ruolo] = vicina ?? migliore;
  };
  if (contrasto(t.taupe, t.cream) < 4.5) regola("taupe", [["cream", 4.5]]);
  if (contrasto(t.muted, t.line) < 4.5) regola("muted", [["line", 4.5], ["cream", 4.5]]);
  if (contrasto(t.refOnDark, t.dark) < 4.5) regola("refOnDark", [["dark", 4.5]]);
  // taupe2 nei temi di categoria disegna solo le linee degli organigrammi (il piè di pagina usa muted
  // e onDarkMuted): basta la soglia degli elementi grafici
  if (contrasto(t.taupe2, t.cream) < 3) regola("taupe2", [["cream", 3]]);
  const [r, g, b] = hex2rgb(t.line).map((v) => Math.round(v * 255));
  t.onDarkLine = `rgba(${r},${g},${b},.16)`;
  // serie e rampa: stessa struttura del petrolio (accento, chiaro, scuro, medio, accento-su-scuro, testo)
  const [La, Ca] = toOklch(def.accent);
  t.serie = [def.accent, fromOklch(toOklch(NAVY.serie[1])[0], 0.05, def.hue), t.dark, t.muted, def.accentDark, t.body];
  t.rampa = [t.dark, fromOklch(La * 0.72, Ca * 0.9, toOklch(def.accent)[2]), def.accent, def.mid, fromOklch(0.9, 0.04, def.hue)];
  return t;
}

export const TEMI_CATEGORIA = {
  auditor: { nome: "Ambra", tema: "ambra", ...AMBRA },
  cybersecurity: { nome: "Blu petrolio", tema: "navy", ...NAVY },
  ...Object.fromEntries(Object.entries(NUOVI).map(([k, d]) => [k, { nome: d.nome, tema: k, ...deriva(d) }])),
};

// coppie testo/fondo che build-slide.mjs usa davvero (ruolo del testo, ruolo del fondo, minimo)
// 4.5 = testo normale; 3 = testo grande o elementi grafici (titoli ≥ 24px, numeri grandi, barre)
const COPPIE = [
  ["ink", "cream", 4.5], ["body", "cream", 4.5], ["muted", "cream", 4.5], ["accent", "cream", 4.5],
  ["ink", "card", 4.5], ["body", "card", 4.5], ["accent", "card", 4.5], ["muted", "card", 4.5],
  ["taupe", "cream", 4.5], ["taupe2", "cream", 3], ["muted", "line", 4.5], ["headOnDark", "dark", 4.5], ["onDarkText", "dark", 4.5], ["onDarkMuted", "dark", 4.5],
  ["accentDark", "dark", 4.5], ["refOnDark", "dark", 4.5],
];

if (process.argv[1]?.endsWith("_temi-categoria.mjs")) {
  let ko = 0;
  for (const [k, t] of Object.entries(TEMI_CATEGORIA)) {
    const righe = COPPIE.map(([a, b, min]) => { const c = contrasto(t[a], t[b]); if (c < min) ko++; return `${a}/${b} ${c.toFixed(1)}${c < min ? " ✗" : ""}`; });
    console.log(`${k.padEnd(13)} ${t.nome.padEnd(18)} ${righe.join(" · ")}`);
  }
  console.log(ko ? `\n${ko} coppie sotto la soglia` : "\nTutte le coppie sopra la soglia");
  const j = process.argv.indexOf("--json");
  if (j !== -1) (await import("node:fs")).writeFileSync(process.argv[j + 1], JSON.stringify(TEMI_CATEGORIA, null, 1));
}
