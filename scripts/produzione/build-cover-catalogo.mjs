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
  // catalogo di dicembre 2026 e FAD-AI-04 (09/12/2026): icone della stessa famiglia per area, da rifinire una per una
  fadai1702101: ICONE.qualita,
  fadai1702501: ICONE.qualita,
  fadai3041501: ICONE.qualita,
  fadla1348501: ICONE.qualita,
  fadla2000001: ICONE.qualita,
  fadla2230101: ICONE.qualita,
  fadla3730101: ICONE.qualita,
  fadla383401: ICONE.qualita,
  fadver1406401: ICONE.qualita,
  fadla2770101: ICONE.privacySistemi,
  fad23105: ICONE.modello231,
  fad23106: ICONE.personale231,
  fad23107: ICONE.apicali231,
  fadac01: ICONE.odv231,
  fadwb01: ICONE.odv231,
  fadwb02: ICONE.odv231,
  fadaml01: ICONE.odv231,
  fadrm01: ICONE.odv231,
  fadcyb03: ICONE.otFondamenti,
  fadcyb04: ICONE.otFondamenti,
  fadnis201: ICONE.otFondamenti,
  fadnis202: ICONE.otFondamenti,
  fadcra01: ICONE.otEsercizio,
  faddora01: ICONE.otEsercizio,
  fadai03: ICONE.otEsercizio,
  fadai04: ICONE.otEsercizio,
  fadcbam01: ICONE.carbonio,
  faddnsh01: ICONE.carbonio,
  fadeudr01: ICONE.carbonio,
  fadlca01: ICONE.carbonio,
  fadecov01: ICONE.sociale,
  fadgri01: ICONE.sociale,
  fadesg03: ICONE.sociale,
  fadetics01: ICONE.piastrelle,
  fadpit01: ICONE.piastrelle,
  fadser01: ICONE.piastrelle,
  fadsal01: ICONE.aggiornamento,
  fadbim01: ICONE.aggiornamento,
  fadpm01: ICONE.aggiornamento,
  fadamm01: ICONE.conciliazione,
  fadval01: ICONE.conciliazione,
  fadbank02: ICONE.conciliazione,
  // 12/12/2026: le quattro copertine che erano immagini di stile diverso entrano nella famiglia, con
  // l'icona della loro area (come fadai03/04, fadcbam01, fadesg03)
  fadai01: ICONE.otEsercizio,
  fadai02: ICONE.otEsercizio,
  fadeen02: ICONE.carbonio,
  fadesg02: ICONE.sociale,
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
