// COPERTINA DI CATALOGO — la miniatura 1586x992 che il catalogo e la landing mostrano per un
// corso (public/covers/<nome>.webp). Riproduce la cornice delle copertine già in uso — fondo
// crema, blob arancioni in alto a sinistra e in basso a destra, disco chiaro al centro, griglia
// di puntini, anello tratteggiato — e cambia SOLO l'icona centrale.
//
// Non sostituisce le copertine esistenti: serve per i corsi nuovi, perché stiano nella stessa
// famiglia visiva senza rifare a mano il fondo.
//
// Uso: node scripts/produzione/build-cover-catalogo.mjs <nome> [<nome> …]   (default: tutti)
import fs from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const W = 1586, H = 992;
// Palette ORIGINALE (arancione): resta quella delle copertine di Auditor ISO. Le altre categorie usano
// il loro colore (12/12/2026), ricavato dai temi delle slide in _temi-categoria.mjs: stessa cornice,
// stesse proporzioni di chiaro e scuro, cambia solo la tinta. --categoria <id> forza la categoria
// (default: quella del corso in produzione/_categorie-corsi.json).
const ARANCIO = {
  cremaA: "#F2E6DD", cremaB: "#F4E8DC", disco: "#F7EDE5", discoOmbra: "#EFE2D6",
  arancio: "#EA650B", arancioCaldo: "#EC7A26", arancioScuro: "#C9540A",
  puntoArancio: "#DE6611", puntoNero: "#2F281B", puntoBeige: "#EBC299",
  oro: "#D9A441", linea: "#E6D8C9",
};
let C = ARANCIO;
const { TEMI_CATEGORIA } = await import("./_temi-categoria.mjs");
const CATEGORIE = JSON.parse(fs.readFileSync("produzione/_categorie-corsi.json", "utf8"));
const forzataIx = process.argv.indexOf("--categoria");
const forzata = forzataIx !== -1 ? process.argv[forzataIx + 1] : null;
function paletteDi(cat) {
  if (!cat || cat === "auditor") return ARANCIO;
  const t = TEMI_CATEGORIA[cat];
  return {
    cremaA: t.line, cremaB: t.cream, disco: "#FFFFFF", discoOmbra: t.line,
    arancio: t.accent, arancioCaldo: t.serie[1] === t.accent ? t.rampa[3] : t.rampa[3], arancioScuro: t.rampa[1],
    puntoArancio: t.accent, puntoNero: t.dark, puntoBeige: t.rampa[4],
    oro: t.rampa[3], linea: t.line,
  };
}

// --- icone: disegnate nel riquadro 0..360 (il centro del disco), tinta piena + rilievo morbido
const ICONE = {
  // ingranaggi + coccarda: la qualità certificata, come la copertina della ISO 9001
  qualita: {
    centro: [166, 196], scala: 1.72,
    disegna: () => `
      ${ingranaggio(124, 146, 94, 10, C.arancio)}
      ${ingranaggio(236, 104, 72, 9, "#EDE0D0")}
      ${coccarda(236, 240, 78)}`,
  },
  // ingranaggio + freccia circolare: corso di aggiornamento, come la copertina della 14001 agg
  aggiornamento: {
    centro: [187, 187], scala: 1.68,
    disegna: () => `
      ${ingranaggio(150, 150, 104, 10, C.arancio)}
      ${frecciaCircolare(252, 252, 80)}`,
  },
  // bilancia in equilibrio + coccarda: la certificazione della parità di genere (UNI/PdR 125)
  parita: {
    centro: [170, 190], scala: 1.62,
    disegna: () => `
      ${bilancia(150, 150, 120)}
      ${coccarda(262, 248, 62)}`,
  },
  // nuvola con la scritta CO2 + foglia: la carbon footprint, misurare e ridurre le emissioni
  carbonio: {
    centro: [180, 185], scala: 1.6,
    disegna: () => `
      ${nuvolaCO2(160, 150, 120)}
      ${foglia(292, 268, 60)}`,
  },
  // scudo con lucchetto + coccarda: privacy e protezione dei dati per il personale (FAD-PRIV-01)
  privacy: {
    centro: [170, 185], scala: 1.6,
    disegna: () => `
      ${scudo(160, 160, 130)}
      ${coccarda(276, 256, 58)}`,
  },
  // scudo + freccia circolare: l'aggiornamento annuale privacy (FAD-PRIV-02)
  privacyAggiornamento: {
    centro: [176, 180], scala: 1.6,
    disegna: () => `
      ${scudo(160, 160, 130)}
      ${frecciaCircolare(272, 262, 70)}`,
  },
  // scudo + ingranaggio: privacy per manager e amministratori di sistema (FAD-PRIV-03)
  privacySistemi: {
    centro: [176, 180], scala: 1.6,
    disegna: () => `
      ${scudo(155, 160, 130)}
      ${ingranaggio(282, 262, 62, 9, C.arancioCaldo)}`,
  },
  // corsi 231 (FAD-231-01/02/03/04): bilancia = responsabilità dell'ente, con un segno per ciascun corso
  // bilancia + ingranaggio: il Modello 231 come sistema da progettare, attuare e verificare
  modello231: {
    centro: [170, 190], scala: 1.62,
    disegna: () => `
      ${bilancia(150, 150, 120)}
      ${ingranaggio(270, 258, 60, 9, C.arancioCaldo)}`,
  },
  // persone + bilancia: la 231 per il personale operativo
  personale231: {
    centro: [176, 190], scala: 1.62,
    disegna: () => `
      ${persone(150, 160, 120)}
      ${bilancia(270, 256, 74)}`,
  },
  // persone + ingranaggio: chi decide e governa l'organizzazione (figure apicali)
  apicali231: {
    centro: [176, 190], scala: 1.62,
    disegna: () => `
      ${persone(150, 160, 120)}
      ${ingranaggio(270, 258, 60, 9, C.arancioCaldo)}`,
  },
  // scudo + bilancia: l'Organismo di Vigilanza
  odv231: {
    centro: [176, 180], scala: 1.6,
    disegna: () => `
      ${scudo(155, 160, 130)}
      ${bilancia(272, 256, 74)}`,
  },
  // griglia di piastrelle + coccarda: il piastrellista certificato (FAD-PIA-01, UNI 11493-1)
  piastrelle: {
    centro: [176, 186], scala: 1.6,
    disegna: () => `
      ${piastrelle(160, 160, 130)}
      ${coccarda(282, 262, 58)}`,
  },
  // tre persone affiancate + coccarda: il sistema di gestione sociale certificato (PAS 24000)
  sociale: {
    centro: [176, 190], scala: 1.62,
    disegna: () => `
      ${persone(150, 160, 120)}
      ${coccarda(268, 252, 60)}`,
  },
  // tre persone + spunta: il lavoro dignitoso verificato (SA8000:2026, FAD-SA8000-02)
  lavoroDignitoso: {
    centro: [176, 190], scala: 1.62,
    disegna: () => `
      ${persone(150, 160, 120)}
      <g filter="url(#rilievo)"><circle cx="272" cy="258" r="56" fill="${C.arancio}"/>
      <path d="M244,258 L264,279 L302,236" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  },
  // casa con un cuore + valigetta: la conciliazione tra vita familiare e lavoro (UNI/PdR 192:2026, FAD-PDR192-01)
  conciliazione: {
    centro: [176, 184], scala: 1.6,
    disegna: () => `
      <g filter="url(#rilievo)">
        <path d="M60,170 L160,82 L260,170 L236,170 L236,282 L84,282 L84,170 Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="10" stroke-linejoin="round"/>
        <path d="M160,250 C120,222 104,202 104,182 C104,164 118,152 134,152 C146,152 155,159 160,168 C165,159 174,152 186,152 C202,152 216,164 216,182 C216,202 200,222 160,250 Z" fill="#FFFFFF"/>
      </g>
      <g filter="url(#rilievo)">
        <rect x="226" y="222" width="104" height="76" rx="12" fill="${C.arancioScuro}"/>
        <path d="M256,222 L256,208 Q256,200 264,200 L292,200 Q300,200 300,208 L300,222" fill="none" stroke="${C.arancioScuro}" stroke-width="9"/>
        <rect x="226" y="250" width="104" height="8" fill="${C.arancioCaldo}"/>
        <rect x="270" y="244" width="16" height="20" rx="3" fill="#FFFFFF"/>
      </g>`,
  },
  // ingranaggio dell'impianto + scudo: la sicurezza informatica industriale, fondamenti IEC 62443 (FAD-CYB-01)
  otFondamenti: {
    centro: [180, 190], scala: 1.6,
    disegna: () => `
      ${ingranaggio(150, 156, 112, 10, C.arancio)}
      ${scudo(270, 252, 76)}`,
  },
  // scudo + ingranaggio piccolo: la sicurezza OT tenuta in esercizio e manutenzione (FAD-CYB-02)
  otEsercizio: {
    centro: [178, 186], scala: 1.6,
    disegna: () => `
      ${scudo(160, 160, 130)}
      ${ingranaggio(280, 262, 66, 9, C.arancioScuro)}`,
  },
};

// griglia 3×3 di piastrelle con le fughe, in tinte alternate: la posa ceramica (piastrellista)
function piastrelle(cx, cy, r) {
  const lato = r * 0.62, fuga = r * 0.08, passo = lato + fuga, x0 = cx - passo * 1.5 + fuga / 2, y0 = cy - passo * 1.5 + fuga / 2;
  const tinte = [C.arancio, C.arancioCaldo, "#EDE0D0", C.arancioCaldo, C.arancio, C.arancioCaldo, "#EDE0D0", C.arancioCaldo, C.arancio];
  return `<g filter="url(#rilievo)">${tinte.map((t, i) =>
    `<rect x="${(x0 + (i % 3) * passo).toFixed(1)}" y="${(y0 + Math.floor(i / 3) * passo).toFixed(1)}" width="${lato.toFixed(1)}" height="${lato.toFixed(1)}" rx="${(r * 0.06).toFixed(1)}" fill="${t}"/>`).join("")}</g>`;
}

// nuvola piena con la scritta CO2 in chiaro (testo SVG: le copertine si rasterizzano nel browser)
function nuvolaCO2(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <circle cx="${cx - r * 0.55}" cy="${cy + r * 0.12}" r="${r * 0.48}" fill="${C.arancio}"/>
    <circle cx="${cx - r * 0.05}" cy="${cy - r * 0.22}" r="${r * 0.62}" fill="${C.arancio}"/>
    <circle cx="${cx + r * 0.55}" cy="${cy + r * 0.08}" r="${r * 0.5}" fill="${C.arancio}"/>
    <rect x="${cx - r * 1.03}" y="${cy + r * 0.1}" width="${r * 2.08}" height="${r * 0.5}" rx="${r * 0.25}" fill="${C.arancio}"/>
    <text x="${cx}" y="${cy + r * 0.3}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700"
      font-size="${r * 0.62}" fill="${C.disco}">CO<tspan font-size="${r * 0.36}" dy="${r * 0.12}">2</tspan></text>
  </g>`;
}

// foglia con nervatura, nel colore oro delle coccarde
function foglia(cx, cy, r) {
  return `<g filter="url(#rilievo)" transform="rotate(-35 ${cx} ${cy})">
    <path d="M${cx},${cy - r} C${cx + r * 0.9},${cy - r * 0.5} ${cx + r * 0.9},${cy + r * 0.5} ${cx},${cy + r}
             C${cx - r * 0.9},${cy + r * 0.5} ${cx - r * 0.9},${cy - r * 0.5} ${cx},${cy - r} Z" fill="${C.oro}"/>
    <path d="M${cx},${cy - r * 0.8} L${cx},${cy + r * 1.25}" stroke="${C.disco}" stroke-width="${r * 0.08}" stroke-linecap="round"/>
  </g>`;
}

// tre figure (testa + busto), quella centrale più grande e in primo piano
function persone(cx, cy, r) {
  const figura = (x, y, k, colore) => `
    <circle cx="${x}" cy="${y - r * 0.42 * k}" r="${r * 0.26 * k}" fill="${colore}"/>
    <path d="M${x - r * 0.46 * k},${y + r * 0.62 * k} C${x - r * 0.46 * k},${y - r * 0.02 * k} ${x + r * 0.46 * k},${y - r * 0.02 * k} ${x + r * 0.46 * k},${y + r * 0.62 * k} Z" fill="${colore}"/>`;
  return `<g filter="url(#rilievo)">
    ${figura(cx - r * 0.62, cy + r * 0.10, 0.78, "#EDE0D0")}
    ${figura(cx + r * 0.62, cy + r * 0.10, 0.78, C.arancioCaldo)}
    ${figura(cx, cy, 1, C.arancio)}
  </g>`;
}

function bilancia(cx, cy, r) {
  const t = C.arancio, sp = r * 0.11;
  const piatto = (x) => `
    <line x1="${x}" y1="${cy - r * 0.62}" x2="${x - r * 0.30}" y2="${cy + r * 0.12}" stroke="${C.arancioScuro}" stroke-width="${sp * 0.38}" stroke-linecap="round"/>
    <line x1="${x}" y1="${cy - r * 0.62}" x2="${x + r * 0.30}" y2="${cy + r * 0.12}" stroke="${C.arancioScuro}" stroke-width="${sp * 0.38}" stroke-linecap="round"/>
    <path d="M${x - r * 0.40},${cy + r * 0.12} A${r * 0.40},${r * 0.26} 0 0 0 ${x + r * 0.40},${cy + r * 0.12} Z" fill="${C.arancioCaldo}"/>`;
  return `<g filter="url(#rilievo)">
    <rect x="${cx - sp / 2}" y="${cy - r * 0.70}" width="${sp}" height="${r * 1.55}" rx="${sp / 2}" fill="${t}"/>
    <path d="M${cx - r * 0.42},${cy + r * 0.98} L${cx + r * 0.42},${cy + r * 0.98} L${cx + r * 0.24},${cy + r * 0.78} L${cx - r * 0.24},${cy + r * 0.78} Z" fill="${C.arancioScuro}"/>
    <rect x="${cx - r * 0.86}" y="${cy - r * 0.68}" width="${r * 1.72}" height="${sp * 0.9}" rx="${sp * 0.45}" fill="${t}"/>
    <circle cx="${cx}" cy="${cy - r * 0.66}" r="${sp * 0.95}" fill="${C.arancioCaldo}" stroke="${t}" stroke-width="${sp * 0.3}"/>
    ${piatto(cx - r * 0.78)}${piatto(cx + r * 0.78)}
  </g>`;
}

function ingranaggio(cx, cy, r, denti, tinta) {
  const rTesta = r, rPiede = r * 0.80, rForo = r * 0.40;
  const passo = (Math.PI * 2) / denti;
  const mezzoTesta = passo * 0.26, mezzoPiede = passo * 0.46;
  const p = (ang, raggio) => `${(cx + Math.cos(ang) * raggio).toFixed(2)},${(cy + Math.sin(ang) * raggio).toFixed(2)}`;
  let d = "";
  for (let i = 0; i < denti; i++) {
    const a = i * passo - Math.PI / 2;
    if (!i) d += `M${p(a - mezzoPiede, rPiede)} `;
    d += `L${p(a - mezzoTesta, rTesta)} A${rTesta},${rTesta} 0 0 1 ${p(a + mezzoTesta, rTesta)} `;
    d += `L${p(a + mezzoPiede, rPiede)} A${rPiede},${rPiede} 0 0 1 ${p(a + passo - mezzoPiede, rPiede)} `;
  }
  return `<g filter="url(#rilievo)">
    <path d="${d}Z" fill="${tinta}" stroke="${tinta}" stroke-width="${r * 0.10}" stroke-linejoin="round"/>
    <circle cx="${cx}" cy="${cy}" r="${rForo}" fill="${C.disco}"/>
  </g>`;
}

// scudo con lucchetto: la protezione dei dati personali (corsi privacy FAD-PRIV)
function scudo(cx, cy, r) {
  const w = r * 0.86, top = cy - r, bot = cy + r;
  const forma = `M${cx},${top} L${cx + w},${top + r * 0.28} L${cx + w},${cy + r * 0.05} ` +
    `Q${cx + w},${bot - r * 0.38} ${cx},${bot} Q${cx - w},${bot - r * 0.38} ${cx - w},${cy + r * 0.05} ` +
    `L${cx - w},${top + r * 0.28} Z`;
  return `<g filter="url(#rilievo)">
    <path d="${forma}" fill="${C.arancio}"/>
    <path d="M${cx},${top + r * 0.16} L${cx + w * 0.78},${top + r * 0.38} L${cx + w * 0.78},${cy + r * 0.05} Q${cx + w * 0.78},${bot - r * 0.5} ${cx},${bot - r * 0.16} Z" fill="${C.arancioScuro}" opacity=".35"/>
    <rect x="${cx - r * 0.34}" y="${cy - r * 0.05}" width="${r * 0.68}" height="${r * 0.52}" rx="${r * 0.08}" fill="#F3E8DB"/>
    <path d="M${cx - r * 0.22},${cy - r * 0.05} v${-r * 0.16} a${r * 0.22},${r * 0.22} 0 0 1 ${r * 0.44},0 v${r * 0.16}"
      fill="none" stroke="#F3E8DB" stroke-width="${r * 0.1}"/>
    <circle cx="${cx}" cy="${cy + r * 0.16}" r="${r * 0.07}" fill="${C.arancioScuro}"/>
    <rect x="${cx - r * 0.025}" y="${cy + r * 0.18}" width="${r * 0.05}" height="${r * 0.15}" fill="${C.arancioScuro}"/>
  </g>`;
}

function coccarda(cx, cy, r) {
  const bolle = 12, passo = (Math.PI * 2) / bolle, rb = r * Math.sin(passo / 2) * 1.05;
  const p = (ang, raggio) => `${(cx + Math.cos(ang) * raggio).toFixed(2)},${(cy + Math.sin(ang) * raggio).toFixed(2)}`;
  let smerlo = `M${p(-Math.PI / 2, r)} `;
  for (let i = 1; i <= bolle; i++) smerlo += `A${rb},${rb} 0 0 1 ${p(-Math.PI / 2 + i * passo, r)} `;
  return `<g filter="url(#rilievo)">
    <path d="M${cx - r * 0.46},${cy + r * 0.55} L${cx - r * 0.54},${cy + r * 1.62} L${cx - r * 0.18},${cy + r * 1.30} L${cx + r * 0.04},${cy + r * 1.64} L${cx + r * 0.02},${cy + r * 0.55} Z" fill="${C.arancioCaldo}"/>
    <path d="M${cx + r * 0.0},${cy + r * 0.55} L${cx + r * 0.04},${cy + r * 1.64} L${cx + r * 0.28},${cy + r * 1.28} L${cx + r * 0.62},${cy + r * 1.58} L${cx + r * 0.50},${cy + r * 0.55} Z" fill="${C.arancioScuro}"/>
    <path d="${smerlo}Z" fill="#F3E8DB"/>
    <circle cx="${cx}" cy="${cy}" r="${r * 0.70}" fill="none" stroke="${C.arancio}" stroke-width="${r * 0.12}"/>
    <path d="M${cx - r * 0.33},${cy + r * 0.01} l${r * 0.23},${r * 0.26} l${r * 0.47},${r * -0.53}"
      fill="none" stroke="${C.arancioCaldo}" stroke-width="${r * 0.17}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

function frecciaCircolare(cx, cy, r) {
  const sp = r * 0.30;
  // ruotata: l'apertura dell'arco finisce dietro l'ingranaggio e la punta resta ben visibile
  return `<g filter="url(#rilievo)" transform="rotate(150,${cx},${cy})">
    <path d="M${cx},${cy - r} A${r},${r} 0 1 1 ${(cx - r * 0.707).toFixed(2)},${(cy + r * 0.707).toFixed(2)}"
      fill="none" stroke="${C.arancioCaldo}" stroke-width="${sp}" stroke-linecap="butt"/>
    <path d="M${(cx + sp * 1.45).toFixed(2)},${(cy - r).toFixed(2)} L${(cx - sp * 0.18).toFixed(2)},${(cy - r - sp * 1.05).toFixed(2)} L${(cx - sp * 0.18).toFixed(2)},${(cy - r + sp * 1.05).toFixed(2)} Z"
      fill="${C.arancioCaldo}"/>
  </g>`;
}

// --- simboli per i corsi del catalogo di dicembre 2026 (13/12/2026): ogni corso ha un simbolo principale
// pertinente + un segno piccolo in basso a destra, come le icone sopra. Tutti nel riquadro (cx, cy, r),
// solo tinte della palette (C), così valgono per ogni categoria.
const n = (v) => v.toFixed(1);
const CHIARO = "#F3E8DB";

// simbolo principale al centro + segno piccolo in basso a destra (la composizione delle icone sopra)
function coppia(principale, segno, rSegno = 62) {
  return { centro: [176, 186], scala: 1.6, disegna: () => `${principale(150, 160, 118)}${segno ? segno(272, 258, rSegno) : ""}` };
}

// lente d'ingrandimento: l'audit
function lente(cx, cy, r) {
  const rr = r * 0.56, x = cx - r * 0.2, y = cy - r * 0.2, sp = r * 0.17;
  return `<g filter="url(#rilievo)">
    <line x1="${n(x + rr * 0.7)}" y1="${n(y + rr * 0.7)}" x2="${n(cx + r * 0.8)}" y2="${n(cy + r * 0.8)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.26)}" stroke-linecap="round"/>
    <circle cx="${n(x)}" cy="${n(y)}" r="${n(rr)}" fill="${CHIARO}" stroke="${C.arancio}" stroke-width="${n(sp)}"/>
    <path d="M${n(x - rr * 0.55)},${n(y)} A${n(rr * 0.55)},${n(rr * 0.55)} 0 0 1 ${n(x)},${n(y - rr * 0.55)}" fill="none" stroke="${C.arancioCaldo}" stroke-width="${n(sp * 0.45)}" stroke-linecap="round"/>
  </g>`;
}

// foglio con angolo piegato: righe di testo o, se dato, un simbolo (€)
function documento(cx, cy, r, simbolo) {
  const w = r * 1.3, h = r * 1.72, x0 = cx - w / 2, y0 = cy - h / 2, pg = r * 0.36;
  const righe = (simbolo ? [0.3, 0.42] : [0.32, 0.46, 0.6, 0.74]).map((t, i, a) =>
    `<line x1="${n(x0 + w * 0.17)}" y1="${n(y0 + h * t)}" x2="${n(x0 + w * (i === a.length - 1 ? 0.6 : 0.83))}" y2="${n(y0 + h * t)}" stroke="${C.disco}" stroke-width="${n(r * 0.075)}" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#rilievo)">
    <path d="M${n(x0)},${n(y0)} L${n(x0 + w - pg)},${n(y0)} L${n(x0 + w)},${n(y0 + pg)} L${n(x0 + w)},${n(y0 + h)} L${n(x0)},${n(y0 + h)} Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="${n(r * 0.08)}" stroke-linejoin="round"/>
    <path d="M${n(x0 + w - pg)},${n(y0)} L${n(x0 + w - pg)},${n(y0 + pg)} L${n(x0 + w)},${n(y0 + pg)} Z" fill="${C.arancioScuro}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.05)}" stroke-linejoin="round"/>
    ${righe}
    ${simbolo ? `<text x="${n(cx)}" y="${n(y0 + h * 0.84)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${n(r * 0.7)}" fill="${C.disco}">${simbolo}</text>` : ""}
  </g>`;
}
const documentoEuro = (cx, cy, r) => documento(cx, cy, r, "€");

// beuta da laboratorio con liquido e bollicine: prove e tarature
function beuta(cx, cy, r) {
  const yc = cy - r * 0.35, yb = cy + r * 0.85, yl = cy + r * 0.2;
  const hl = 0.18 + 0.57 * ((yl - yc) / (yb - yc));
  const corpo = `M${n(cx - r * 0.18)},${n(cy - r * 0.9)} L${n(cx - r * 0.18)},${n(yc)} L${n(cx - r * 0.75)},${n(yb)} L${n(cx + r * 0.75)},${n(yb)} L${n(cx + r * 0.18)},${n(yc)} L${n(cx + r * 0.18)},${n(cy - r * 0.9)}`;
  return `<g filter="url(#rilievo)">
    <path d="${corpo} Z" fill="${CHIARO}"/>
    <path d="M${n(cx - r * hl)},${n(yl)} L${n(cx + r * hl)},${n(yl)} L${n(cx + r * 0.75)},${n(yb)} L${n(cx - r * 0.75)},${n(yb)} Z" fill="${C.arancio}"/>
    <path d="${corpo}" fill="none" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.1)}" stroke-linejoin="round"/>
    <rect x="${n(cx - r * 0.32)}" y="${n(cy - r * 1.02)}" width="${n(r * 0.64)}" height="${n(r * 0.16)}" rx="${n(r * 0.08)}" fill="${C.arancioScuro}"/>
    <circle cx="${n(cx - r * 0.2)}" cy="${n(cy + r * 0.55)}" r="${n(r * 0.09)}" fill="${C.disco}"/>
    <circle cx="${n(cx + r * 0.18)}" cy="${n(cy + r * 0.4)}" r="${n(r * 0.06)}" fill="${C.disco}"/>
    <circle cx="${n(cx + r * 0.05)}" cy="${n(cy + r * 0.66)}" r="${n(r * 0.05)}" fill="${C.disco}"/>
  </g>`;
}

// croce su riquadro: i dispositivi medici
function croceMedica(cx, cy, r) {
  const s = r * 1.6, b = r * 0.44, l = r * 1.1;
  return `<g filter="url(#rilievo)">
    <rect x="${n(cx - s / 2)}" y="${n(cy - s / 2)}" width="${n(s)}" height="${n(s)}" rx="${n(r * 0.3)}" fill="${C.arancio}"/>
    <rect x="${n(cx - b / 2)}" y="${n(cy - l / 2)}" width="${n(b)}" height="${n(l)}" rx="${n(r * 0.06)}" fill="${C.disco}"/>
    <rect x="${n(cx - l / 2)}" y="${n(cy - b / 2)}" width="${n(l)}" height="${n(b)}" rx="${n(r * 0.06)}" fill="${C.disco}"/>
  </g>`;
}

// tre unità server impilate con le spie: i servizi IT
function server(cx, cy, r) {
  const w = r * 1.7, h = r * 0.5, g = r * 0.12, y0 = cy - (3 * h + 2 * g) / 2;
  return `<g filter="url(#rilievo)">${[C.arancio, C.arancioCaldo, C.arancio].map((t, i) => {
    const y = y0 + i * (h + g);
    return `<rect x="${n(cx - w / 2)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.1)}" fill="${t}"/>
      <line x1="${n(cx - w * 0.36)}" y1="${n(y + h / 2)}" x2="${n(cx + w * 0.02)}" y2="${n(y + h / 2)}" stroke="${C.disco}" stroke-width="${n(r * 0.08)}" stroke-linecap="round"/>
      <circle cx="${n(cx + w * 0.22)}" cy="${n(y + h / 2)}" r="${n(r * 0.07)}" fill="${C.disco}"/>
      <circle cx="${n(cx + w * 0.36)}" cy="${n(y + h / 2)}" r="${n(r * 0.07)}" fill="${C.disco}"/>`;
  }).join("")}</g>`;
}

// orologio: i tempi di ripristino della continuità operativa
function orologio(cx, cy, r) {
  const tacche = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return `<circle cx="${n(cx + Math.cos(a) * r * 0.62)}" cy="${n(cy + Math.sin(a) * r * 0.62)}" r="${n(r * (i % 3 ? 0.035 : 0.065))}" fill="${C.arancioCaldo}"/>`;
  }).join("");
  return `<g filter="url(#rilievo)">
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.95)}" fill="${C.arancio}"/>
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.76)}" fill="${CHIARO}"/>${tacche}
    <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${n(cy - r * 0.5)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.1)}" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy}" x2="${n(cx + r * 0.36)}" y2="${n(cy + r * 0.18)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.1)}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.09)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// trave a doppio T in rilievo: le strutture metalliche
function traveI(cx, cy, r) {
  const fw = r * 1.4, ft = r * 0.28, ww = r * 0.34, h = r * 1.5;
  const profilo = (dx, dy) => {
    const x = cx - r * 0.18 + dx, y = cy + r * 0.12 + dy, t = y - h / 2, b = y + h / 2;
    return `M${n(x - fw / 2)},${n(t)} H${n(x + fw / 2)} V${n(t + ft)} H${n(x + ww / 2)} V${n(b - ft)} H${n(x + fw / 2)} V${n(b)} H${n(x - fw / 2)} V${n(b - ft)} H${n(x - ww / 2)} V${n(t + ft)} H${n(x - fw / 2)} Z`;
  };
  const passi = 16, ex = r * 0.42, ey = -r * 0.3;
  const corpo = Array.from({ length: passi }, (_, i) => `<path d="${profilo(ex * (1 - i / passi), ey * (1 - i / passi))}" fill="${C.arancioScuro}"/>`).join("");
  return `<g filter="url(#rilievo)">${corpo}<path d="${profilo(0, 0)}" fill="${C.arancio}"/></g>`;
}

function formaFiamma(cx, cy, r) {
  return `M${n(cx)},${n(cy - r)} C${n(cx + r * 0.2)},${n(cy - r * 0.5)} ${n(cx + r * 0.8)},${n(cy - r * 0.25)} ${n(cx + r * 0.72)},${n(cy + r * 0.35)} ` +
    `C${n(cx + r * 0.64)},${n(cy + r * 0.85)} ${n(cx + r * 0.28)},${n(cy + r)} ${n(cx)},${n(cy + r)} C${n(cx - r * 0.28)},${n(cy + r)} ${n(cx - r * 0.64)},${n(cy + r * 0.85)} ${n(cx - r * 0.72)},${n(cy + r * 0.35)} ` +
    `C${n(cx - r * 0.78)},${n(cy - r * 0.05)} ${n(cx - r * 0.5)},${n(cy - r * 0.25)} ${n(cx - r * 0.38)},${n(cy - r * 0.58)} C${n(cx - r * 0.2)},${n(cy - r * 0.3)} ${n(cx - r * 0.08)},${n(cy - r * 0.5)} ${n(cx)},${n(cy - r)} Z`;
}
// fiamma a tre strati: la saldatura
function fiamma(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <path d="${formaFiamma(cx, cy, r)}" fill="${C.arancio}"/>
    <path d="${formaFiamma(cx, cy + r * 0.45, r * 0.55)}" fill="${C.arancioCaldo}"/>
    <path d="${formaFiamma(cx, cy + r * 0.7, r * 0.3)}" fill="${CHIARO}"/>
  </g>`;
}

// elmetto da cantiere: salute e sicurezza sul lavoro
function casco(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx - r * 0.82)},${n(cy + r * 0.22)} C${n(cx - r * 0.82)},${n(cy - r * 0.8)} ${n(cx + r * 0.82)},${n(cy - r * 0.8)} ${n(cx + r * 0.82)},${n(cy + r * 0.22)} Z" fill="${C.arancio}"/>
    <rect x="${n(cx - r * 0.13)}" y="${n(cy - r * 0.58)}" width="${n(r * 0.26)}" height="${n(r * 0.8)}" rx="${n(r * 0.1)}" fill="${C.arancioCaldo}"/>
    <rect x="${n(cx - r * 1.05)}" y="${n(cy + r * 0.16)}" width="${n(r * 2.1)}" height="${n(r * 0.26)}" rx="${n(r * 0.13)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// pila di monete
function monete(cx, cy, r) {
  const rx = r * 0.78, ry = r * 0.28, sp = r * 0.22;
  return `<g filter="url(#rilievo)">${[0, 1, 2, 3].map((i) => {
    const y = cy + r * 0.55 - i * r * 0.36;
    return `<rect x="${n(cx - rx)}" y="${n(y)}" width="${n(rx * 2)}" height="${n(sp)}" fill="${C.arancioScuro}"/>
      <ellipse cx="${cx}" cy="${n(y + sp)}" rx="${n(rx)}" ry="${n(ry)}" fill="${C.arancioScuro}"/>
      <ellipse cx="${cx}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${i % 2 ? C.arancioCaldo : C.arancio}"/>
      <ellipse cx="${cx}" cy="${n(y)}" rx="${n(rx * 0.7)}" ry="${n(ry * 0.66)}" fill="none" stroke="${C.disco}" stroke-width="${n(r * 0.04)}" opacity=".7"/>`;
  }).join("")}</g>`;
}

// moneta con l'euro
function moneta(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.92)}" fill="${C.arancioCaldo}"/>
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.74)}" fill="none" stroke="${C.disco}" stroke-width="${n(r * 0.07)}"/>
    <text x="${cx}" y="${n(cy + r * 0.36)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${n(r * 1.0)}" fill="${C.disco}">€</text>
  </g>`;
}

// cartello di divieto
function divieto(cx, cy, r) {
  const d = r * 0.6;
  return `<g filter="url(#rilievo)">
    <circle cx="${cx}" cy="${cy}" r="${n(r * 0.84)}" fill="${C.disco}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.2)}"/>
    <line x1="${n(cx - d)}" y1="${n(cy - d)}" x2="${n(cx + d)}" y2="${n(cy + d)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.2)}"/>
  </g>`;
}

// fischietto con le onde del suono: il whistleblowing
function fischietto(cx, cy, r) {
  const bx = cx - r * 0.3, by = cy + r * 0.18, br = r * 0.62;
  const onde = [-1, 0, 1].map((k) => `<line x1="${n(cx + r * 1.02)}" y1="${n(by - br + r * 0.24 + k * r * 0.24)}" x2="${n(cx + r * 1.3)}" y2="${n(by - br + r * 0.24 + k * r * 0.4)}" stroke="${C.arancioCaldo}" stroke-width="${n(r * 0.09)}" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#rilievo)">
    <circle cx="${n(bx - r * 0.55)}" cy="${n(by - r * 0.62)}" r="${n(r * 0.18)}" fill="none" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.08)}"/>
    <rect x="${n(bx)}" y="${n(by - br)}" width="${n(r * 1.22)}" height="${n(r * 0.5)}" rx="${n(r * 0.1)}" fill="${C.arancio}"/>
    <circle cx="${n(bx)}" cy="${n(by)}" r="${n(br)}" fill="${C.arancio}"/>
    <circle cx="${n(bx)}" cy="${n(by)}" r="${n(br * 0.42)}" fill="${C.arancioCaldo}"/>
    <rect x="${n(bx + r * 0.1)}" y="${n(by - br - r * 0.04)}" width="${n(r * 0.28)}" height="${n(r * 0.16)}" rx="${n(r * 0.04)}" fill="${C.arancioScuro}"/>
    ${onde}
  </g>`;
}

// busta chiusa: le segnalazioni, le notifiche
function busta(cx, cy, r) {
  const w = r * 1.8, h = r * 1.2, x0 = cx - w / 2, y0 = cy - h / 2;
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.12)}" fill="${C.arancio}"/>
    <path d="M${n(x0 + r * 0.14)},${n(y0 + h - r * 0.14)} L${n(cx - r * 0.3)},${n(cy + r * 0.02)} M${n(x0 + w - r * 0.14)},${n(y0 + h - r * 0.14)} L${n(cx + r * 0.3)},${n(cy + r * 0.02)}" stroke="${C.arancioCaldo}" stroke-width="${n(r * 0.08)}" stroke-linecap="round"/>
    <path d="M${n(x0 + r * 0.12)},${n(y0 + r * 0.12)} L${n(cx)},${n(cy + r * 0.14)} L${n(x0 + w - r * 0.12)},${n(y0 + r * 0.12)}" fill="none" stroke="${C.disco}" stroke-width="${n(r * 0.1)}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

// indicatore a lancetta su tre fasce: il livello di rischio
function tachimetro(cx, cy, r) {
  const R = r * 0.82, y = cy + r * 0.3, sp = r * 0.3;
  const arco = (a0, a1, t) => {
    const p = (a) => `${n(cx + Math.cos(a) * R)},${n(y + Math.sin(a) * R)}`;
    return `<path d="M${p(a0)} A${n(R)},${n(R)} 0 0 1 ${p(a1)}" fill="none" stroke="${t}" stroke-width="${n(sp)}"/>`;
  };
  const a = -Math.PI * 0.27;
  return `<g filter="url(#rilievo)">
    ${arco(Math.PI, Math.PI * 1.32, "#EDE0D0")}${arco(Math.PI * 1.34, Math.PI * 1.66, C.arancioCaldo)}${arco(Math.PI * 1.68, Math.PI * 2, C.arancio)}
    <line x1="${cx}" y1="${n(y)}" x2="${n(cx + Math.cos(a) * R * 0.86)}" y2="${n(y + Math.sin(a) * R * 0.86)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.11)}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${n(y)}" r="${n(r * 0.15)}" fill="${C.arancioScuro}"/>
    <rect x="${n(cx - r * 1.0)}" y="${n(y + r * 0.26)}" width="${n(r * 2.0)}" height="${n(r * 0.16)}" rx="${n(r * 0.08)}" fill="${C.arancio}"/>
  </g>`;
}

// schermo con righe di testo: il lavoro al computer
function monitor(cx, cy, r) {
  const w = r * 1.9, h = r * 1.25, x0 = cx - w / 2, y0 = cy - h / 2 - r * 0.2, m = r * 0.11;
  const righe = [[0.2, 0.62], [0.3, 0.5], [0.3, 0.72], [0.2, 0.45]].map(([a, b], i) =>
    `<line x1="${n(x0 + w * a)}" y1="${n(y0 + h * (0.28 + i * 0.15))}" x2="${n(x0 + w * b)}" y2="${n(y0 + h * (0.28 + i * 0.15))}" stroke="${i % 2 ? C.arancioCaldo : C.arancio}" stroke-width="${n(r * 0.08)}" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx - r * 0.22)},${n(y0 + h)} L${n(cx + r * 0.22)},${n(y0 + h)} L${n(cx + r * 0.32)},${n(y0 + h + r * 0.34)} L${n(cx - r * 0.32)},${n(y0 + h + r * 0.34)} Z" fill="${C.arancioScuro}"/>
    <rect x="${n(cx - r * 0.6)}" y="${n(y0 + h + r * 0.3)}" width="${n(r * 1.2)}" height="${n(r * 0.14)}" rx="${n(r * 0.07)}" fill="${C.arancioScuro}"/>
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.12)}" fill="${C.arancio}"/>
    <rect x="${n(x0 + m)}" y="${n(y0 + m)}" width="${n(w - 2 * m)}" height="${n(h - 2 * m)}" rx="${n(r * 0.05)}" fill="${CHIARO}"/>
    ${righe}
  </g>`;
}

// edificio a colonne: l'istituzione, la banca
function edificio(cx, cy, r) {
  const w = r * 1.8, x0 = cx - w / 2, top = cy - r * 0.95;
  const colonne = [0, 1, 2, 3].map((i) => `<rect x="${n(x0 + w * 0.1 + i * w * 0.24)}" y="${n(cy - r * 0.32)}" width="${n(w * 0.12)}" height="${n(r * 0.92)}" fill="${C.arancioCaldo}"/>`).join("");
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx)},${n(top)} L${n(x0 + w + r * 0.04)},${n(cy - r * 0.48)} L${n(x0 - r * 0.04)},${n(cy - r * 0.48)} Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="${n(r * 0.08)}" stroke-linejoin="round"/>
    <circle cx="${n(cx)}" cy="${n(cy - r * 0.64)}" r="${n(r * 0.1)}" fill="${C.disco}"/>
    <rect x="${n(x0)}" y="${n(cy - r * 0.48)}" width="${n(w)}" height="${n(r * 0.16)}" fill="${C.arancio}"/>
    ${colonne}
    <rect x="${n(x0)}" y="${n(cy + r * 0.6)}" width="${n(w)}" height="${n(r * 0.16)}" fill="${C.arancio}"/>
    <rect x="${n(x0 - r * 0.1)}" y="${n(cy + r * 0.76)}" width="${n(w + r * 0.2)}" height="${n(r * 0.16)}" rx="${n(r * 0.04)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// triangolo di allerta: l'incidente da notificare
function allerta(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx)},${n(cy - r * 0.9)} L${n(cx + r * 0.98)},${n(cy + r * 0.78)} L${n(cx - r * 0.98)},${n(cy + r * 0.78)} Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="${n(r * 0.18)}" stroke-linejoin="round"/>
    <rect x="${n(cx - r * 0.08)}" y="${n(cy - r * 0.38)}" width="${n(r * 0.16)}" height="${n(r * 0.66)}" rx="${n(r * 0.08)}" fill="${C.disco}"/>
    <circle cx="${n(cx)}" cy="${n(cy + r * 0.5)}" r="${n(r * 0.1)}" fill="${C.disco}"/>
  </g>`;
}

// microchip con i piedini: l'elemento digitale; con una scritta al centro (IA)
function chip(cx, cy, r, scritta) {
  const s = r * 1.3, pin = [-0.33, -0.11, 0.11, 0.33];
  const piedini = pin.map((p) => [
    `<rect x="${n(cx + p * s - r * 0.05)}" y="${n(cy - s / 2 - r * 0.22)}" width="${n(r * 0.1)}" height="${n(r * 0.24)}" rx="${n(r * 0.03)}"/>`,
    `<rect x="${n(cx + p * s - r * 0.05)}" y="${n(cy + s / 2 - r * 0.02)}" width="${n(r * 0.1)}" height="${n(r * 0.24)}" rx="${n(r * 0.03)}"/>`,
    `<rect x="${n(cx - s / 2 - r * 0.22)}" y="${n(cy + p * s - r * 0.05)}" width="${n(r * 0.24)}" height="${n(r * 0.1)}" rx="${n(r * 0.03)}"/>`,
    `<rect x="${n(cx + s / 2 - r * 0.02)}" y="${n(cy + p * s - r * 0.05)}" width="${n(r * 0.24)}" height="${n(r * 0.1)}" rx="${n(r * 0.03)}"/>`]).flat().join("");
  return `<g filter="url(#rilievo)">
    <g fill="${C.arancioScuro}">${piedini}</g>
    <rect x="${n(cx - s / 2)}" y="${n(cy - s / 2)}" width="${n(s)}" height="${n(s)}" rx="${n(r * 0.14)}" fill="${C.arancio}"/>
    <rect x="${n(cx - s * 0.32)}" y="${n(cy - s * 0.32)}" width="${n(s * 0.64)}" height="${n(s * 0.64)}" rx="${n(r * 0.08)}" fill="${CHIARO}"/>
    ${scritta ? `<text x="${n(cx)}" y="${n(cy + r * 0.17)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${n(r * 0.46)}" fill="${C.arancioScuro}">${scritta}</text>` : ""}
  </g>`;
}
const chipIA = (cx, cy, r) => chip(cx, cy, r, "IA");

// fumetto di conversazione: l'assistente
function fumetto(cx, cy, r) {
  const w = r * 1.7, h = r * 1.15, x0 = cx - w / 2, y0 = cy - h / 2 - r * 0.1;
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.32)}" fill="${C.arancioCaldo}"/>
    <path d="M${n(x0 + w * 0.22)},${n(y0 + h - 2)} L${n(x0 + w * 0.14)},${n(y0 + h + r * 0.38)} L${n(x0 + w * 0.44)},${n(y0 + h - 2)} Z" fill="${C.arancioCaldo}"/>
    ${[-0.42, 0, 0.42].map((d) => `<circle cx="${n(cx + d * r)}" cy="${n(y0 + h / 2)}" r="${n(r * 0.12)}" fill="${C.disco}"/>`).join("")}
  </g>`;
}

// libro aperto: l'alfabetizzazione
function libro(cx, cy, r) {
  const t = cy - r * 0.62, b = cy + r * 0.66;
  const pagina = (s, tinta) => `<path d="M${n(cx)},${n(t + r * 0.1)} C${n(cx + s * r * 0.4)},${n(t - r * 0.08)} ${n(cx + s * r * 0.75)},${n(t - r * 0.08)} ${n(cx + s * r * 1.02)},${n(t)} L${n(cx + s * r * 1.02)},${n(b - r * 0.1)} C${n(cx + s * r * 0.75)},${n(b - r * 0.18)} ${n(cx + s * r * 0.4)},${n(b - r * 0.18)} ${n(cx)},${n(b)} Z" fill="${tinta}"/>`;
  const righe = (s) => [0.12, 0.32, 0.52].map((k) => `<line x1="${n(cx + s * r * 0.2)}" y1="${n(t + r * 0.28 + k * r)}" x2="${n(cx + s * r * 0.82)}" y2="${n(t + r * 0.24 + k * r)}" stroke="${C.disco}" stroke-width="${n(r * 0.07)}" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx - r * 1.1)},${n(t + r * 0.12)} L${n(cx - r * 1.1)},${n(b + r * 0.06)} L${n(cx + r * 1.1)},${n(b + r * 0.06)} L${n(cx + r * 1.1)},${n(t + r * 0.12)} Z" fill="${C.arancioScuro}"/>
    ${pagina(-1, C.arancio)}${pagina(1, C.arancioCaldo)}${righe(-1)}${righe(1)}
  </g>`;
}

// spina elettrica col cavo: i connettori
function spina(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx)},${n(cy + r * 0.38)} C${n(cx)},${n(cy + r * 0.9)} ${n(cx - r * 0.8)},${n(cy + r * 0.6)} ${n(cx - r * 0.85)},${n(cy + r * 1.0)}" fill="none" stroke="${C.arancioCaldo}" stroke-width="${n(r * 0.17)}" stroke-linecap="round"/>
    <rect x="${n(cx - r * 0.3)}" y="${n(cy - r * 0.95)}" width="${n(r * 0.14)}" height="${n(r * 0.42)}" rx="${n(r * 0.05)}" fill="${C.arancioScuro}"/>
    <rect x="${n(cx + r * 0.16)}" y="${n(cy - r * 0.95)}" width="${n(r * 0.14)}" height="${n(r * 0.42)}" rx="${n(r * 0.05)}" fill="${C.arancioScuro}"/>
    <path d="M${n(cx - r * 0.6)},${n(cy - r * 0.56)} L${n(cx + r * 0.6)},${n(cy - r * 0.56)} L${n(cx + r * 0.6)},${n(cy)} Q${n(cx + r * 0.6)},${n(cy + r * 0.42)} ${n(cx)},${n(cy + r * 0.42)} Q${n(cx - r * 0.6)},${n(cy + r * 0.42)} ${n(cx - r * 0.6)},${n(cy)} Z" fill="${C.arancio}"/>
    <line x1="${n(cx - r * 0.34)}" y1="${n(cy - r * 0.26)}" x2="${n(cx + r * 0.34)}" y2="${n(cy - r * 0.26)}" stroke="${C.disco}" stroke-width="${n(r * 0.07)}" stroke-linecap="round"/>
  </g>`;
}

// container da trasporto: le merci importate
function container(cx, cy, r) {
  const w = r * 1.95, h = r * 1.1, x0 = cx - w / 2, y0 = cy - h / 2;
  const nervi = Array.from({ length: 7 }, (_, i) => `<line x1="${n(x0 + w * (0.12 + i * 0.127))}" y1="${n(y0 + h * 0.2)}" x2="${n(x0 + w * (0.12 + i * 0.127))}" y2="${n(y0 + h * 0.8)}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.07)}" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.06)}" fill="${C.arancio}"/>
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h * 0.1)}" fill="${C.arancioScuro}"/>
    <rect x="${n(x0)}" y="${n(y0 + h * 0.9)}" width="${n(w)}" height="${n(h * 0.1)}" fill="${C.arancioScuro}"/>
    ${nervi}
  </g>`;
}

// albero: le foreste
function albero(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <rect x="${n(cx - r * 0.11)}" y="${n(cy + r * 0.1)}" width="${n(r * 0.22)}" height="${n(r * 0.85)}" rx="${n(r * 0.05)}" fill="${C.arancioScuro}"/>
    <circle cx="${n(cx - r * 0.42)}" cy="${n(cy)}" r="${n(r * 0.48)}" fill="${C.arancioCaldo}"/>
    <circle cx="${n(cx + r * 0.42)}" cy="${n(cy)}" r="${n(r * 0.48)}" fill="${C.arancioCaldo}"/>
    <circle cx="${n(cx)}" cy="${n(cy - r * 0.42)}" r="${n(r * 0.6)}" fill="${C.arancio}"/>
  </g>`;
}

// spunta in un cerchio pieno: verificato, conforme
function spunta(cx, cy, r) {
  return `<g filter="url(#rilievo)"><circle cx="${cx}" cy="${cy}" r="${n(r * 0.9)}" fill="${C.arancio}"/>
    <path d="M${n(cx - r * 0.45)},${n(cy)} L${n(cx - r * 0.1)},${n(cy + r * 0.36)} L${n(cx + r * 0.5)},${n(cy - r * 0.34)}" fill="none" stroke="#FFFFFF" stroke-width="${n(r * 0.22)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

// grafico a barre crescenti: i dati rendicontati
function barre(cx, cy, r) {
  const base = cy + r * 0.8, w = r * 0.36, hh = [0.6, 0.95, 1.25, 1.6];
  return `<g filter="url(#rilievo)">
    ${hh.map((h, i) => `<rect x="${n(cx - r * 0.98 + i * r * 0.5)}" y="${n(base - h * r)}" width="${n(w)}" height="${n(h * r)}" rx="${n(r * 0.06)}" fill="${i % 2 ? C.arancioCaldo : C.arancio}"/>`).join("")}
    <rect x="${n(cx - r * 1.1)}" y="${n(base)}" width="${n(r * 2.2)}" height="${n(r * 0.12)}" rx="${n(r * 0.06)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// muro di mattoni con il pannello isolante (il simbolo a zigzag dell'isolamento): il cappotto
function muro(cx, cy, r) {
  const w = r * 1.9, h = r * 1.6, x0 = cx - w / 2 + r * 0.2, y0 = cy - h / 2, fila = h / 5, mat = w / 3;
  let m = "";
  for (let i = 0; i < 5; i++) for (let j = -1; j < 3; j++) {
    const x = x0 + j * mat + (i % 2 ? mat / 2 : 0), xa = Math.max(x, x0), xb = Math.min(x + mat, x0 + w);
    if (xb - xa > 4) m += `<rect x="${n(xa + 3)}" y="${n(y0 + i * fila + 3)}" width="${n(xb - xa - 6)}" height="${n(fila - 6)}" rx="3" fill="${(i + j) % 2 ? C.arancio : C.arancioCaldo}"/>`;
  }
  const pw = w * 0.38, px = x0 - r * 0.3;
  let zz = `M${n(px + pw * 0.18)},${n(y0 + r * 0.14)}`;
  for (let k = 1; k <= 8; k++) zz += ` L${n(px + pw * (k % 2 ? 0.82 : 0.18))},${n(y0 + r * 0.14 + k * (h - r * 0.28) / 8)}`;
  return `<g filter="url(#rilievo)">${m}
    <rect x="${n(px)}" y="${n(y0 - r * 0.06)}" width="${n(pw)}" height="${n(h + r * 0.12)}" rx="${n(r * 0.06)}" fill="${CHIARO}" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.07)}"/>
    <path d="${zz}" fill="none" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.06)}" stroke-linejoin="round"/>
  </g>`;
}

// rullo da pittore sopra una pennellata: il pittore edile
function rullo(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <rect x="${n(cx - r * 1.05)}" y="${n(cy + r * 0.32)}" width="${n(r * 1.5)}" height="${n(r * 0.5)}" rx="${n(r * 0.25)}" fill="${C.arancioCaldo}" opacity=".55"/>
    <path d="M${n(cx + r * 0.6)},${n(cy - r * 0.66)} L${n(cx + r * 0.88)},${n(cy - r * 0.66)} L${n(cx + r * 0.88)},${n(cy - r * 0.18)} L${n(cx)},${n(cy - r * 0.1)} L${n(cx)},${n(cy + r * 0.25)}" fill="none" stroke="${C.arancioScuro}" stroke-width="${n(r * 0.1)}" stroke-linejoin="round" stroke-linecap="round"/>
    <rect x="${n(cx - r * 0.95)}" y="${n(cy - r * 0.95)}" width="${n(r * 1.55)}" height="${n(r * 0.58)}" rx="${n(r * 0.2)}" fill="${C.arancio}"/>
    <rect x="${n(cx - r * 0.12)}" y="${n(cy + r * 0.2)}" width="${n(r * 0.24)}" height="${n(r * 0.8)}" rx="${n(r * 0.1)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// finestra a due ante col davanzale: i serramenti
function finestra(cx, cy, r) {
  const w = r * 1.45, h = r * 1.75, x0 = cx - w / 2, y0 = cy - h / 2 - r * 0.08, m = r * 0.14, g = r * 0.1;
  const vw = (w - 2 * m - g) / 2, vh = (h - 2 * m - g) / 2;
  const vetri = [0, 1].map((i) => [0, 1].map((j) => `<rect x="${n(x0 + m + i * (vw + g))}" y="${n(y0 + m + j * (vh + g))}" width="${n(vw)}" height="${n(vh)}" rx="${n(r * 0.03)}" fill="${CHIARO}"/>`).join("")).join("");
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.06)}" fill="${C.arancio}"/>${vetri}
    <line x1="${n(x0 + m + vw * 0.3)}" y1="${n(y0 + m + vh * 0.6)}" x2="${n(x0 + m + vw * 0.7)}" y2="${n(y0 + m + vh * 0.2)}" stroke="${C.arancioCaldo}" stroke-width="${n(r * 0.06)}" stroke-linecap="round"/>
    <rect x="${n(x0 - r * 0.16)}" y="${n(y0 + h)}" width="${n(w + r * 0.32)}" height="${n(r * 0.16)}" rx="${n(r * 0.05)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// cubo in assonometria con la griglia: il modello informativo (BIM)
function cubo(cx, cy, r) {
  const a = r * 0.95, dx = a * 0.866, dy = a * 0.5;
  const T = [cx, cy - a], L = [cx - dx, cy - dy], R = [cx + dx, cy - dy], M = [cx, cy], BL = [cx - dx, cy + dy], BR = [cx + dx, cy + dy], B = [cx, cy + a];
  const P = (p) => `${n(p[0])},${n(p[1])}`;
  const tra = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const lin = (p, q) => `<line x1="${n(p[0])}" y1="${n(p[1])}" x2="${n(q[0])}" y2="${n(q[1])}"/>`;
  const griglia = [1 / 3, 2 / 3].map((t) =>
    lin(tra(L, M, t), tra(BL, B, t)) + lin(tra(L, BL, t), tra(M, B, t)) +
    lin(tra(M, R, t), tra(B, BR, t)) + lin(tra(M, B, t), tra(R, BR, t)) +
    lin(tra(L, T, t), tra(M, R, t)) + lin(tra(L, M, t), tra(T, R, t))).join("");
  return `<g filter="url(#rilievo)">
    <path d="M${P(T)} L${P(R)} L${P(M)} L${P(L)} Z" fill="${C.arancioCaldo}"/>
    <path d="M${P(L)} L${P(M)} L${P(B)} L${P(BL)} Z" fill="${C.arancio}"/>
    <path d="M${P(M)} L${P(R)} L${P(BR)} L${P(B)} Z" fill="${C.arancioScuro}"/>
    <g stroke="${C.disco}" stroke-width="${n(r * 0.035)}" opacity=".75">${griglia}</g>
  </g>`;
}

// tabellone di Gantt: le attività del progetto nel tempo
function gantt(cx, cy, r) {
  const w = r * 1.9, h = r * 1.55, x0 = cx - w / 2, y0 = cy - h / 2;
  const att = [[0.08, 0.38], [0.28, 0.62], [0.5, 0.82], [0.66, 0.92]];
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.12)}" fill="${C.arancio}"/>
    <rect x="${n(x0 + r * 0.1)}" y="${n(y0 + r * 0.32)}" width="${n(w - r * 0.2)}" height="${n(h - r * 0.42)}" rx="${n(r * 0.05)}" fill="${CHIARO}"/>
    ${[0.25, 0.5, 0.75].map((t) => `<circle cx="${n(x0 + w * t)}" cy="${n(y0 + r * 0.16)}" r="${n(r * 0.06)}" fill="${C.disco}"/>`).join("")}
    ${att.map(([a, b], i) => `<rect x="${n(x0 + w * a)}" y="${n(y0 + r * 0.45 + i * r * 0.27)}" width="${n(w * (b - a))}" height="${n(r * 0.17)}" rx="${n(r * 0.08)}" fill="${i % 2 ? C.arancioCaldo : C.arancio}"/>`).join("")}
  </g>`;
}

// palazzina a più piani: il condominio
function palazzo(cx, cy, r) {
  const w = r * 1.35, h = r * 1.9, x0 = cx - w / 2, y0 = cy - h / 2;
  let fin = "";
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) fin += `<rect x="${n(x0 + w * (0.14 + j * 0.28))}" y="${n(y0 + r * 0.18 + i * r * 0.34)}" width="${n(w * 0.16)}" height="${n(r * 0.2)}" rx="${n(r * 0.03)}" fill="${CHIARO}"/>`;
  return `<g filter="url(#rilievo)">
    <rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" rx="${n(r * 0.06)}" fill="${C.arancio}"/>
    <rect x="${n(x0 - r * 0.08)}" y="${n(y0 - r * 0.08)}" width="${n(w + r * 0.16)}" height="${n(r * 0.12)}" rx="${n(r * 0.04)}" fill="${C.arancioScuro}"/>
    ${fin}
    <rect x="${n(cx - r * 0.16)}" y="${n(y0 + h - r * 0.42)}" width="${n(r * 0.32)}" height="${n(r * 0.42)}" rx="${n(r * 0.04)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// chiave
function chiave(cx, cy, r) {
  return `<g filter="url(#rilievo)" transform="rotate(-40 ${cx} ${cy})">
    <circle cx="${n(cx - r * 0.5)}" cy="${n(cy)}" r="${n(r * 0.42)}" fill="${C.arancioScuro}"/>
    <circle cx="${n(cx - r * 0.5)}" cy="${n(cy)}" r="${n(r * 0.17)}" fill="${C.disco}"/>
    <rect x="${n(cx - r * 0.15)}" y="${n(cy - r * 0.1)}" width="${n(r * 1.1)}" height="${n(r * 0.2)}" rx="${n(r * 0.06)}" fill="${C.arancioScuro}"/>
    <rect x="${n(cx + r * 0.55)}" y="${n(cy + r * 0.05)}" width="${n(r * 0.14)}" height="${n(r * 0.3)}" fill="${C.arancioScuro}"/>
    <rect x="${n(cx + r * 0.8)}" y="${n(cy + r * 0.05)}" width="${n(r * 0.14)}" height="${n(r * 0.22)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// casa con finestra, porta e camino: l'immobile
function casa(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <rect x="${n(cx + r * 0.42)}" y="${n(cy - r * 0.72)}" width="${n(r * 0.18)}" height="${n(r * 0.42)}" fill="${C.arancioScuro}"/>
    <path d="M${n(cx - r * 0.98)},${n(cy)} L${n(cx)},${n(cy - r * 0.85)} L${n(cx + r * 0.98)},${n(cy)} L${n(cx + r * 0.76)},${n(cy)} L${n(cx + r * 0.76)},${n(cy + r * 0.92)} L${n(cx - r * 0.76)},${n(cy + r * 0.92)} L${n(cx - r * 0.76)},${n(cy)} Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="${n(r * 0.09)}" stroke-linejoin="round"/>
    <rect x="${n(cx - r * 0.5)}" y="${n(cy + r * 0.12)}" width="${n(r * 0.36)}" height="${n(r * 0.32)}" rx="${n(r * 0.04)}" fill="${CHIARO}"/>
    <rect x="${n(cx + r * 0.12)}" y="${n(cy + r * 0.3)}" width="${n(r * 0.36)}" height="${n(r * 0.62)}" rx="${n(r * 0.04)}" fill="${C.arancioScuro}"/>
  </g>`;
}

// fulmine: l'energia
function fulmine(cx, cy, r) {
  return `<g filter="url(#rilievo)">
    <path d="M${n(cx + r * 0.2)},${n(cy - r)} L${n(cx - r * 0.62)},${n(cy + r * 0.12)} L${n(cx - r * 0.04)},${n(cy + r * 0.12)} L${n(cx - r * 0.28)},${n(cy + r)} L${n(cx + r * 0.62)},${n(cy - r * 0.18)} L${n(cx + r * 0.04)},${n(cy - r * 0.18)} Z" fill="${C.arancio}" stroke="${C.arancio}" stroke-width="${n(r * 0.1)}" stroke-linejoin="round"/>
  </g>`;
}

// foglia piena in tinta scura con la nervatura chiara (la foglia oro sopra resta per le icone già pubblicate)
function fogliaPiena(cx, cy, r, tinta = C.arancioScuro) {
  return `<g filter="url(#rilievo)" transform="rotate(-35 ${cx} ${cy})">
    <path d="M${n(cx)},${n(cy - r)} C${n(cx + r * 0.9)},${n(cy - r * 0.5)} ${n(cx + r * 0.9)},${n(cy + r * 0.5)} ${n(cx)},${n(cy + r)} C${n(cx - r * 0.9)},${n(cy + r * 0.5)} ${n(cx - r * 0.9)},${n(cy - r * 0.5)} ${n(cx)},${n(cy - r)} Z" fill="${tinta}"/>
    <path d="M${n(cx)},${n(cy - r * 0.75)} L${n(cx)},${n(cy + r * 1.2)}" stroke="${C.disco}" stroke-width="${n(r * 0.08)}" stroke-linecap="round"/>
  </g>`;
}
const fogliaGrande = (cx, cy, r) => fogliaPiena(cx, cy, r * 0.95, C.arancio);
// ciclo di vita: freccia circolare piena attorno a una foglia
function ciclo(cx, cy, r) {
  const R = r * 0.82, sp = R * 0.28;
  return `<g filter="url(#rilievo)" transform="rotate(150,${cx},${cy})">
    <path d="M${cx},${n(cy - R)} A${n(R)},${n(R)} 0 1 1 ${n(cx - R * 0.707)},${n(cy + R * 0.707)}" fill="none" stroke="${C.arancio}" stroke-width="${n(sp)}"/>
    <path d="M${n(cx + sp * 1.45)},${n(cy - R)} L${n(cx - sp * 0.18)},${n(cy - R - sp * 1.05)} L${n(cx - sp * 0.18)},${n(cy - R + sp * 1.05)} Z" fill="${C.arancio}"/>
  </g>${fogliaPiena(cx, cy, r * 0.4, C.arancioCaldo)}`;
}
// la coccarda come simbolo principale, alzata perché i nastri restino nel disco
const coccardaGrande = (cx, cy, r) => coccarda(cx, cy - r * 0.38, r * 0.92);
const ingranaggioSegno = (cx, cy, r) => ingranaggio(cx, cy, r, 9, C.arancioCaldo);
const ingranaggioGrande = (cx, cy, r) => ingranaggio(cx, cy, r * 0.95, 10, C.arancio);
const scudoGrande = (cx, cy, r) => scudo(cx, cy, r * 1.1);
const persone3 = (cx, cy, r) => persone(cx, cy, r);
const bilanciaGrande = (cx, cy, r) => bilancia(cx, cy - 10, r);

function svg(icona, posa) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="fondo" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="${C.cremaA}"/><stop offset="1" stop-color="${C.cremaB}"/>
    </linearGradient>
    <linearGradient id="blobAlto" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.arancio}"/><stop offset="1" stop-color="${C.arancioCaldo}"/>
    </linearGradient>
    <linearGradient id="blobBasso" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.arancioCaldo}"/><stop offset="1" stop-color="${C.arancio}"/>
    </linearGradient>
    <filter id="rilievo" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="7" stdDeviation="9" flood-color="#8A6A4A" flood-opacity=".22"/>
    </filter>
    <filter id="morbido" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#fondo)"/>

  <!-- blob arancione in alto a sinistra, con la sfumatura morbida verso il fondo -->
  <path d="M0,0 L268,0 C262,86 236,150 186,196 C130,248 58,262 0,250 Z" fill="url(#blobAlto)"/>
  <path d="M0,0 L300,0 C292,96 262,166 206,216 C144,272 64,288 0,276 Z" fill="url(#blobAlto)" opacity=".28" filter="url(#morbido)"/>

  <!-- onda arancione in basso a destra -->
  <path d="M1586,560 C1420,600 1330,712 1256,812 C1196,894 1126,952 1040,992 L1586,992 Z" fill="url(#blobBasso)"/>

  <!-- linea sottile che accompagna l'onda -->
  <path d="M1586,470 C1380,530 1268,660 1196,800 C1156,878 1098,946 1022,992"
    fill="none" stroke="${C.linea}" stroke-width="2.5" opacity=".9"/>

  <!-- anello tratteggiato a destra -->
  <circle cx="1560" cy="430" r="250" fill="none" stroke="${C.puntoBeige}" stroke-width="3"
    stroke-dasharray="7 15" opacity=".85"/>

  <!-- griglia di puntini a sinistra -->
  <g fill="${C.puntoBeige}" opacity=".95">
    ${Array.from({ length: 8 }, (_, r) => Array.from({ length: 5 }, (_, c) =>
      `<circle cx="${36 + c * 32}" cy="${534 + r * 32}" r="4"/>`).join("")).join("")}
  </g>
  <circle cx="378" cy="578" r="11" fill="${C.puntoArancio}"/>
  <circle cx="387" cy="634" r="7" fill="${C.puntoNero}"/>
  <circle cx="1234" cy="610" r="13" fill="${C.puntoBeige}"/>

  <!-- disco centrale + filo dorato sul bordo in basso a destra -->
  <circle cx="794" cy="476" r="388" fill="${C.discoOmbra}" opacity=".85"/>
  <circle cx="790" cy="468" r="388" fill="${C.disco}"/>
  <path d="M1178,468 A388,388 0 0 1 688,845" fill="none" stroke="${C.oro}" stroke-width="3" opacity=".7"/>

  <!-- icona, centrata e scalata per riempire il disco come nelle altre copertine -->
  <g transform="${posa}">${icona}</g>
</svg>`;
}

const CORSI = {
  "9001v26": ICONE.qualita,
  agg9001: ICONE.aggiornamento,
  fadpdr125: ICONE.parita,
  fadpas24000: ICONE.sociale,
  fadcfp01: ICONE.carbonio,
  fadpriv01: ICONE.privacy,
  fadpriv02: ICONE.privacyAggiornamento,
  fadpriv03: ICONE.privacySistemi,
  fadpia01: ICONE.piastrelle,
  fad23101: ICONE.modello231,
  fad23102: ICONE.personale231,
  fad23103: ICONE.apicali231,
  fad23104: ICONE.odv231,
  fadsa800002: ICONE.lavoroDignitoso,
  fadpdr192: ICONE.conciliazione,
  fadcyb01: ICONE.otFondamenti,
  fadcyb02: ICONE.otEsercizio,
  // catalogo di dicembre 2026 e FAD-AI-04: dal 13/12/2026 ogni corso ha il suo simbolo (simbolo del tema + segno)
  fadai1702101: coppia(coccardaGrande, lente, 70),
  fadai1702501: coppia(beuta, lente, 70),
  fadai3041501: coppia(persone3, lente, 70),
  fadla1348501: coppia(croceMedica, lente, 70),
  fadla2000001: coppia(server, lente, 70),
  fadla2230101: coppia(orologio, lente, 70),
  fadla3730101: coppia(bilanciaGrande, lente, 70),
  fadla383401: coppia(traveI, lente, 70),
  fadver1406401: coppia(nuvolaCO2, lente, 70),
  fadla2770101: coppia(scudoGrande, lente, 70),
  fad23105: coppia(fogliaGrande, bilancia, 74),
  fad23106: coppia(casco, bilancia, 74),
  fad23107: coppia(documentoEuro, bilancia, 74),
  fadac01: coppia(monete, divieto, 62),
  fadwb01: coppia(fischietto, scudo, 70),
  fadwb02: coppia(busta, scudo, 70),
  fadaml01: coppia(moneta, lente, 70),
  fadrm01: coppia(tachimetro, coccarda, 58),
  fadcyb03: coppia(monitor, scudo, 70),
  fadcyb04: coppia(ingranaggioGrande, tachimetro, 64),
  fadnis201: coppia(persone3, scudo, 70),
  fadnis202: coppia(allerta, busta, 60),
  fadcra01: coppia(chip, scudo, 70),
  faddora01: coppia(edificio, scudo, 70),
  fadai03: coppia(libro, chipIA, 56),
  fadai04: coppia(spina, chipIA, 56),
  fadcbam01: coppia(container, nuvolaCO2, 58),
  faddnsh01: coppia(documento, fogliaPiena, 60),
  fadeudr01: coppia(albero, spunta, 62),
  fadlca01: coppia(ciclo, documento, 52),
  fadecov01: coppia(coccardaGrande, fogliaPiena, 60),
  fadgri01: coppia(documento, barre, 56),
  fadesg03: coppia(barre, fogliaPiena, 60),
  fadetics01: coppia(muro, coccarda, 58),
  fadpit01: coppia(rullo, coccarda, 58),
  fadser01: coppia(finestra, coccarda, 58),
  fadsal01: coppia(fiamma, coccarda, 58),
  fadbim01: coppia(cubo, coccarda, 58),
  fadpm01: coppia(gantt, coccarda, 58),
  fadamm01: coppia(palazzo, chiave, 62),
  fadval01: coppia(casa, moneta, 58),
  fadbank02: coppia(edificio, monete, 56),
  // 12/12/2026: le quattro copertine che erano immagini di stile diverso entrano nella famiglia, con
  // l'icona della loro area (come fadai03/04, fadcbam01, fadesg03)
  fadai01: coppia(chipIA, fumetto, 64),
  fadai02: coppia(chipIA, ingranaggioSegno, 64),
  fadeen02: coppia(fulmine, ingranaggioSegno, 64),
  fadesg02: coppia(persone3, fogliaPiena, 60),
};

const DISCO = { x: 790, y: 478 };

const voluti = process.argv.slice(2).filter((a, i, v) => !a.startsWith("--") && v[i - 1] !== "--categoria");
const nomi = voluti.length ? voluti : Object.keys(CORSI);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
fs.mkdirSync("public/covers", { recursive: true });

for (const nome of nomi) {
  const icona = CORSI[nome];
  C = paletteDi(forzata ?? CATEGORIE[nome]);
  if (!icona) { console.log(`skip ${nome}: nessuna icona definita`); continue; }
  const [cx, cy] = icona.centro, k = icona.scala;
  const posa = `translate(${(DISCO.x - cx * k).toFixed(1)},${(DISCO.y - cy * k).toFixed(1)}) scale(${k})`;
  const markup = svg(icona.disegna(), posa);
  await page.setContent(`<style>html,body{margin:0;padding:0}</style>${markup}`, { waitUntil: "load" });
  const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: W, height: H } });
  const out = `public/covers/${nome}.webp`;
  await sharp(png).webp({ quality: 88 }).toFile(out);
  console.log(`${out} · ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
await browser.close();
process.exit(0);
