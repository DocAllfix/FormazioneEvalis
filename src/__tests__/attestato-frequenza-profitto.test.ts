import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildAttestatoFrequenzaProfittoPdf, CORSI_FREQUENZA_PROFITTO } from "@/features/certificates/attestato-frequenza-profitto-pdf";

// Il provvisorio dei corsi FAD-CYB col modello «Attestato di frequenza e profitto» del committente
// (fac-simile del 30/11/2026). Dati inventati: il repository è pubblico.

const base = {
  learnerName: "Maria Rossi",
  nascita: "nato/a a Roma il 1 gennaio 1980 – C.F. RSSMRA80A41H501X",
  courseTitle: "Cybersecurity industriale secondo la IEC 62443 – Fondamenti",
  codiceCorso: "FAD-CYB-01",
  contenuti: CORSI_FREQUENZA_PROFITTO["cybersecurity-industriale-secondo-la-iec-62443-fondamenti"].contenuti,
  durataMinuti: 1200,
  punteggio: 85,
  soglia: 75,
  issuedAt: new Date("2026-12-12T18:00:00Z"),
  number: "EVALIS-2026-ABCDEF12",
  verifyUrl: "https://www.evalisacademy.it/verify/3f6c2a1e-8b7d-4c1e-9a2b-5d4e3f2a1b0c",
  luogo: "Aversa (CE)",
  ente: "EVALIS S.R.L. – Aversa (CE) – www.evalisacademy.it",
};

describe("provvisorio FAD-CYB: attestato di frequenza e profitto", () => {
  it("è un PDF vero, una pagina A4 orizzontale, col numero nel titolo del documento", async () => {
    const doc = await PDFDocument.load(await buildAttestatoFrequenzaProfittoPdf(base));
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 842, height: 595 });
    expect(doc.getTitle()).toBe(`Attestato ${base.number}`);
  });

  it("non si rompe senza punteggio, senza nascita, con titolo lungo e caratteri che il font non ha", async () => {
    const bytes = await buildAttestatoFrequenzaProfittoPdf({
      ...base,
      nascita: undefined,
      punteggio: null,
      learnerName: "Bartłomiej Świątkowski-Della Valle Andreoli 测试",
      courseTitle: "Cybersecurity industriale secondo la IEC 62443 – Esercizio e manutenzione della sicurezza OT",
      prerequisito: "FAD-CYB-01",
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
  });

  it("i due corsi del committente hanno codice, soglia 75% e sei contenuti", () => {
    const corsi = Object.values(CORSI_FREQUENZA_PROFITTO);
    expect(corsi.map((c) => c.codice).sort()).toEqual(["FAD-CYB-01", "FAD-CYB-02"]);
    for (const c of corsi) {
      expect(c.soglia).toBe(75);
      expect(c.contenuti).toHaveLength(6);
    }
  });
});
