// La scheda corso negli articoli, resa LATO SERVER come la pagina vera: tutta cliccabile verso la
// pagina del corso in catalogo, con categoria, durata, moduli, prezzo (barrato in lancio) e CTA.

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SchedaCorso } from "../components/blog/scheda-corso";
import type { SchedaCorsoBlog } from "../features/catalog/scheda-blog";

const base: SchedaCorsoBlog = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "iso-9001-auditor",
  titolo: "Auditor ISO 9001",
  categoria: "Auditor ISO",
  immagine: "https://example.com/copertina.webp",
  ore: 24,
  moduli: 5,
  priceCents: 59900,
  listPriceCents: 107900,
  currency: "eur",
};

const rendi = (s: SchedaCorsoBlog) =>
  renderToStaticMarkup(createElement(SchedaCorso, { scheda: s, posizione: 2, articolo: "guida-9001", cluster: "Qualità" }));

describe("SchedaCorso", () => {
  it("un solo link, verso la pagina del corso in catalogo, che contiene tutta la scheda", () => {
    const h = rendi(base);
    expect(h.match(/<a /g)?.length).toBe(1);
    expect(h).toContain('href="/catalogo/iso-9001-auditor"');
    expect(h.trim().startsWith("<a ")).toBe(true);
    expect(h.trim().endsWith("</a>")).toBe(true);
  });

  it("immagine, titolo, categoria, durata, moduli, CTA", () => {
    const h = rendi(base);
    for (const t of ["copertina.webp", "Auditor ISO 9001", "Auditor ISO", "24 ore", "5 moduli", "Scopri il corso"]) expect(h).toContain(t);
  });

  it("promozione: prezzo di lancio, listino barrato e badge", () => {
    const h = rendi(base);
    expect(h).toContain("Prezzo lancio");
    expect(h).toContain("line-through");
    expect(h).toMatch(/599/);
    expect(h).toMatch(/1\.079/);
  });

  it("senza promozione: niente badge né barrato; senza prezzo: «Su richiesta»", () => {
    const h = rendi({ ...base, listPriceCents: null });
    expect(h).not.toContain("Prezzo lancio");
    expect(h).not.toContain("line-through");
    expect(rendi({ ...base, priceCents: null, listPriceCents: null })).toContain("Su richiesta");
  });

  it("1 modulo al singolare; senza immagine e senza ore la scheda resta valida", () => {
    const h = rendi({ ...base, moduli: 1, immagine: null, ore: null });
    expect(h).toContain("1 modulo");
    expect(h).not.toContain("<img");
    expect(h).not.toContain(" ore");
  });
});
