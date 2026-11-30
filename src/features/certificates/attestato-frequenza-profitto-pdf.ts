// «ATTESTATO DI FREQUENZA E PROFITTO»: il PROVVISORIO dei corsi che il committente ha voluto col SUO
// modello (fac-simile del 30/11/2026, corsi FAD-CYB-01 e FAD-CYB-02 sulla IEC 62443), con le diciture
// del fac-simile. Il flusso non cambia: il provvisorio nasce a fine corso e il certificato accreditato
// CERTIS lo carica lo staff dopo la revisione. Adattamenti per Academy rispetto al fac-simile: il
// monogramma al posto del logo, il QR di verifica accanto al codice, il timbro EVALIS Academy fra le due
// righe di firma (il repository è pubblico: niente firme vere nel codice, come dal 06/11/2026).
// Il codice di verifica è il numero dell'attestato, quello che la pagina pubblica riconosce.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { scrivibile } from "./pdf";
import { NOTO_SANS_REGULAR, NOTO_SANS_BOLD } from "./font-certificato";
import { CORMORANT_SEMIBOLD, MONOGRAMMA_EVALIS_PNG } from "./grafica-attestato-evalis";

/** I corsi col modello «frequenza e profitto», per slug: codice del committente e contenuti stampati. */
export const CORSI_FREQUENZA_PROFITTO: Record<string, { codice: string; contenuti: string[]; prerequisito?: string; soglia: number }> = {
  "cybersecurity-industriale-secondo-la-iec-62443-fondamenti": {
    codice: "FAD-CYB-01",
    soglia: 75,
    contenuti: [
      "Sistemi IACS e differenze IT/OT",
      "Struttura della serie IEC 62443",
      "Ruoli: asset owner, integratore, fornitore",
      "Zone, condotti e livelli di sicurezza (SL)",
      "Requisiti fondamentali (FR) e di sistema",
      "Programma di sicurezza e ciclo di vita",
    ],
  },
  "cybersecurity-industriale-iec-62443-esercizio-e-manutenzione-della-sicurezza-ot": {
    codice: "FAD-CYB-02",
    soglia: 75,
    prerequisito: "FAD-CYB-01",
    contenuti: [
      "Gestione di patch e vulnerabilità",
      "Monitoraggio, log e rilevamento intrusioni",
      "Hardening, account e controllo accessi",
      "Backup, ripristino e continuità operativa",
      "Gestione degli incidenti OT",
      "Gestione delle modifiche e audit periodici",
    ],
  },
};

export interface AttestatoFrequenzaProfittoData {
  learnerName: string;
  /** "nato/a a Roma il 1 gennaio 1980 – C.F. RSSMRA80A01H501U" (se i dati ci sono) */
  nascita?: string;
  courseTitle: string;
  codiceCorso: string;
  contenuti: string[];
  prerequisito?: string;
  durataMinuti: number;
  /** Punteggio dell'esame finale superato, in percentuale (null se non registrato). */
  punteggio: number | null;
  soglia: number;
  /** Data di rilascio stampata accanto al luogo. */
  issuedAt: Date;
  number: string;
  verifyUrl: string;
  luogo: string;
  /** Riga legale in fondo (ragione sociale, sede, sito). */
  ente: string;
}

const BLU = rgb(0.122, 0.306, 0.471); // #1F4E78, il blu del fac-simile
const ORO = rgb(0.69, 0.53, 0.2);
const INCHIOSTRO = rgb(0.1, 0.1, 0.1);
const GRIGIO = rgb(0.33, 0.33, 0.33);
const GRIGIO_CHIARO = rgb(0.8, 0.82, 0.85);
// timbro EVALIS Academy (stessi colori del definitivo EVALIS, 06/11/2026)
const TIMBRO_ANELLO = rgb(0.639, 0.478, 0.133);
const TIMBRO_ANELLO_INTERNO = rgb(0.847, 0.812, 0.722);
const TIMBRO_EVALIS = rgb(0.478, 0.353, 0.094);
const TIMBRO_ACADEMY = rgb(0.541, 0.518, 0.471);

type Fonts = { testo: PDFFont; forte: PDFFont; timbro: PDFFont };

async function caricaFonts(doc: PDFDocument): Promise<Fonts> {
  try {
    doc.registerFontkit(fontkit);
    const [testo, forte, timbro] = await Promise.all([
      doc.embedFont(Buffer.from(NOTO_SANS_REGULAR, "base64")),
      doc.embedFont(Buffer.from(NOTO_SANS_BOLD, "base64")),
      doc.embedFont(Buffer.from(CORMORANT_SEMIBOLD, "base64")),
    ]);
    return { testo, forte, timbro };
  } catch (e) {
    // un font che non si carica non deve mai impedire il PDF: si ripiega sui font standard
    console.error("[certificati] font dell'attestato di frequenza non caricati, ripiego su Helvetica", e);
    const [testo, forte, timbro] = await Promise.all([
      doc.embedFont(StandardFonts.Helvetica),
      doc.embedFont(StandardFonts.HelveticaBold),
      doc.embedFont(StandardFonts.TimesRomanBold),
    ]);
    return { testo, forte, timbro };
  }
}

const ore = (minuti: number) => {
  const h = minuti / 60;
  const n = Number.isInteger(h) ? String(h) : h.toFixed(1).replace(".", ",");
  return `${n} ${h === 1 ? "ora" : "ore"}`;
};

function righe(testo: string, f: PDFFont, size: number, larghezza: number, max: number): string[] {
  const out: string[] = [];
  let corrente = "";
  for (const parola of testo.split(/\s+/).filter(Boolean)) {
    const prova = corrente ? `${corrente} ${parola}` : parola;
    if (f.widthOfTextAtSize(prova, size) <= larghezza || !corrente) corrente = prova;
    else {
      out.push(corrente);
      corrente = parola;
    }
  }
  if (corrente) out.push(corrente);
  return out.length <= max ? out : [...out.slice(0, max - 1), out.slice(max - 1).join(" ")];
}

function adatta(testo: string, f: PDFFont, size: number, larghezza: number, min: number): number {
  let s = size;
  while (s > min && f.widthOfTextAtSize(testo, s) > larghezza) s -= 0.5;
  return s;
}

export async function buildAttestatoFrequenzaProfittoPdf(d: AttestatoFrequenzaProfittoData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Attestato ${d.number}`);
  doc.setAuthor("EVALIS Academy");
  const page = doc.addPage([842, 595]); // A4 orizzontale
  const { width, height } = page.getSize();
  const f = await caricaFonts(doc);
  const cx = width / 2;

  const testoA = (testo: string, x: number, y: number, size: number, font: PDFFont, color: RGB = INCHIOSTRO, allinea: "s" | "c" | "d" = "s") => {
    const t = scrivibile(testo, font);
    const w = font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: allinea === "s" ? x : allinea === "c" ? x - w / 2 : x - w, y, size, font, color });
  };
  const spaziato = (testo: string, x: number, y: number, size: number, font: PDFFont, passo: number, color: RGB, allinea: "s" | "c" = "c") => {
    const t = scrivibile(testo, font);
    const totale = Array.from(t).reduce((w, c) => w + font.widthOfTextAtSize(c, size) + passo, -passo);
    let px = allinea === "c" ? x - totale / 2 : x;
    for (const c of Array.from(t)) {
      page.drawText(c, { x: px, y, size, font, color });
      px += font.widthOfTextAtSize(c, size) + passo;
    }
  };

  // ── Cornice: blu esterna, oro interna (come il fac-simile) ───────────────────────────
  page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 18, y: 18, width: width - 36, height: height - 36, borderColor: BLU, borderWidth: 2.4 });
  page.drawRectangle({ x: 25, y: 25, width: width - 50, height: height - 50, borderColor: ORO, borderWidth: 0.7 });

  // ── Intestazione: logo + EVALIS ACADEMY a sinistra, numero e codice a destra ─────────
  const logo = await doc.embedPng(Buffer.from(MONOGRAMMA_EVALIS_PNG, "base64"));
  const lato = 44;
  page.drawImage(logo, { x: 66, y: height - 58 - lato, width: lato, height: lato });
  spaziato("EVALIS ACADEMY", 122, height - 80, 15, f.forte, 2.2, BLU, "s");
  testoA("Formazione professionale a distanza", 122, height - 95, 8.5, f.testo, GRIGIO);
  const dx = width - 66;
  const num = scrivibile(d.number, f.forte);
  testoA(num, dx, height - 72, 9, f.forte, INCHIOSTRO, "d");
  testoA("Attestato n. ", dx - f.forte.widthOfTextAtSize(num, 9), height - 72, 9, f.testo, INCHIOSTRO, "d");
  const cod = scrivibile(d.codiceCorso, f.forte);
  testoA(cod, dx, height - 86, 9, f.forte, INCHIOSTRO, "d");
  testoA("Codice corso ", dx - f.forte.widthOfTextAtSize(cod, 9), height - 86, 9, f.testo, INCHIOSTRO, "d");

  // ── Titolo ───────────────────────────────────────────────────────────────────────────
  spaziato("ATTESTATO DI FREQUENZA E PROFITTO", cx, height - 152, 25, f.forte, 2.6, BLU);
  page.drawLine({ start: { x: cx - 48, y: height - 166 }, end: { x: cx + 48, y: height - 166 }, thickness: 1.4, color: ORO });

  // ── Titolare ─────────────────────────────────────────────────────────────────────────
  testoA("Si attesta che", cx, height - 190, 11, f.testo, INCHIOSTRO, "c");
  const nome = scrivibile(d.learnerName.toUpperCase(), f.forte);
  testoA(nome, cx, height - 224, adatta(nome, f.forte, 26, width - 260, 16), f.forte, INCHIOSTRO, "c");
  page.drawLine({ start: { x: cx - 185, y: height - 233 }, end: { x: cx + 185, y: height - 233 }, thickness: 0.6, color: BLU });
  let y = height - 249;
  if (d.nascita) {
    testoA(d.nascita, cx, y, 8.5, f.testo, GRIGIO, "c");
    y -= 21;
  } else {
    y -= 8;
  }
  testoA("ha frequentato e superato con profitto il corso di formazione", cx, y, 11, f.testo, INCHIOSTRO, "c");
  y -= 28;
  for (const r of righe(d.courseTitle, f.forte, 17, width - 200, 2)) {
    testoA(r, cx, y, 17, f.forte, BLU, "c");
    y -= 21;
  }

  // ── Fascia dei dati: durata, modalità, esame (il periodo del fac-simile è tolto, 30/11/2026) ──
  const fx0 = 66, fx1 = width - 66;
  const fy = y - 4;
  page.drawLine({ start: { x: fx0, y: fy }, end: { x: fx1, y: fy }, thickness: 0.6, color: GRIGIO_CHIARO });
  page.drawLine({ start: { x: fx0, y: fy - 48 }, end: { x: fx1, y: fy - 48 }, thickness: 0.6, color: GRIGIO_CHIARO });
  const esito = d.punteggio != null ? `${d.punteggio}% (soglia ${d.soglia}%)` : `superato (soglia ${d.soglia}%)`;
  const celle: [string, string][] = [
    ["DURATA", ore(d.durataMinuti)],
    ["MODALITÀ", "FAD asincrona"],
    ["ESAME FINALE", esito],
  ];
  const passoCella = (fx1 - fx0) / celle.length;
  celle.forEach(([etichetta, valore], i) => {
    const x = fx0 + passoCella * (i + 0.5);
    spaziato(etichetta, x, fy - 17, 7.5, f.testo, 0.9, GRIGIO);
    const v = scrivibile(valore, f.forte);
    testoA(v, x, fy - 35, adatta(v, f.forte, 11, passoCella - 12, 8), f.forte, BLU, "c");
  });

  // ── Contenuti del corso (tre colonne, come il fac-simile) ────────────────────────────
  let cy = fy - 72;
  spaziato(`CONTENUTI DEL CORSO${d.prerequisito ? ` · PREREQUISITO: ${d.prerequisito}` : ""}`, fx0, cy, 7.5, f.testo, 0.9, GRIGIO, "s");
  cy -= 15;
  const colonna = (fx1 - fx0) / 3;
  d.contenuti.forEach((c, i) => {
    const x = fx0 + colonna * (i % 3);
    const yy = cy - Math.floor(i / 3) * 14;
    const t = `${i + 1}. ${c}`;
    testoA(t, x, yy, adatta(scrivibile(t, f.testo), f.testo, 8.5, colonna - 10, 6.5), f.testo, INCHIOSTRO);
  });

  // ── Piede: luogo, data e verifica a sinistra; due righe di firma col timbro ──────────
  const piede = 104;
  const luogo = scrivibile(`${d.luogo}, `, f.testo);
  testoA(luogo, fx0, piede + 12, 9, f.testo);
  testoA(d.issuedAt.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Rome" }), fx0 + f.testo.widthOfTextAtSize(luogo, 9), piede + 12, 9, f.forte);
  const qrPng = await doc.embedPng(await QRCode.toDataURL(d.verifyUrl, { margin: 0, width: 200, color: { dark: "#1F4E78", light: "#ffffff" } }));
  const qr = 42;
  page.drawImage(qrPng, { x: fx0, y: piede - 40, width: qr, height: qr });
  testoA("Verifica autenticità:", fx0 + qr + 8, piede - 10, 7.5, f.testo, GRIGIO);
  const url = scrivibile(d.verifyUrl, f.testo);
  testoA(url, fx0 + qr + 8, piede - 21, adatta(url, f.testo, 7.5, 250, 5.5), f.testo, GRIGIO);
  testoA(`codice ${d.number}`, fx0 + qr + 8, piede - 32, 7.5, f.testo, GRIGIO);

  const firme: [string, number][] = [["Il Direttore del corso", width - 66 - 300], ["Il Legale rappresentante", width - 66 - 110]];
  for (const [ruolo, x] of firme) {
    page.drawLine({ start: { x: x - 62, y: piede + 4 }, end: { x: x + 62, y: piede + 4 }, thickness: 0.6, color: INCHIOSTRO });
    testoA(ruolo, x, piede - 10, 8.5, f.forte, INCHIOSTRO, "c");
  }
  // timbro EVALIS Academy (vettoriale) fra le due righe di firma
  const tx = width - 66 - 205, ty = piede + 8;
  page.drawCircle({ x: tx, y: ty, size: 30, borderColor: TIMBRO_ANELLO, borderWidth: 1.4 });
  page.drawCircle({ x: tx, y: ty, size: 25, borderColor: TIMBRO_ANELLO_INTERNO, borderWidth: 0.7 });
  spaziato("EVALIS", tx, ty - 2.5, 10, f.timbro, 1, TIMBRO_EVALIS);
  spaziato("ACADEMY", tx, ty - 10, 4.4, f.forte, 1.2, TIMBRO_ACADEMY);

  // ── Riga legale (dicitura del fac-simile) ────────────────────────────────────────────
  const legale = `${d.ente} · Attestato di formazione rilasciato da EVALIS Academy: non costituisce certificazione ISA né certificazione delle competenze ai sensi della ISO/IEC 17024.`;
  let ly = 46;
  for (const r of righe(legale, f.testo, 7, width - 160, 2)) {
    testoA(r, cx, ly, 7, f.testo, GRIGIO, "c");
    ly -= 10;
  }
  return doc.save();
}
