// Schede corso negli articoli: il marcatore [course_card slug="..."] come arriva DAVVERO da
// WordPress (virgolette trasformate, entita', paragrafi) diventa un posto-scheda nella posizione
// esatta; dove non puo' diventare scheda non resta mai visibile come testo grezzo.

import { describe, it, expect } from "vitest";
import { dividiPerSchede, componiPezzi, senzaMarcatori } from "../features/blog/schede-corso";
import { sanificaHtml } from "../features/blog/sanitize";

const corsi = (p: ReturnType<typeof dividiPerSchede>) => p.filter((x) => x.tipo === "corso").map((x) => (x as { slug: string }).slug);
const testo = (p: ReturnType<typeof dividiPerSchede>) => p.filter((x) => x.tipo === "html").map((x) => (x as { html: string }).html).join("");

describe("dividiPerSchede", () => {
  it("marcatore da solo nel paragrafo → posto-scheda nella posizione esatta", () => {
    const p = dividiPerSchede('<p>Prima.</p><p>[course_card slug="iso-9001"]</p><p>Dopo.</p>');
    expect(p).toEqual([
      { tipo: "html", html: "<p>Prima.</p>" },
      { tipo: "corso", slug: "iso-9001" },
      { tipo: "html", html: "<p>Dopo.</p>" },
    ]);
  });

  it("virgolette trasformate da WordPress e dalla sanificazione", () => {
    for (const q of ["&#8221;", "&#8243;", "&quot;", "”", "″", "'", "&#8217;", ""]) {
      const apre = q === "&#8221;" ? "&#8220;" : q === "”" ? "“" : q;
      const p = dividiPerSchede(`<p>[course_card slug=${apre}corso-x${q}]</p>`);
      expect(corsi(p), `virgolette ${q}`).toEqual(["corso-x"]);
    }
  });

  it("spazi, &nbsp;, maiuscole e attributi del paragrafo", () => {
    const p = dividiPerSchede('<p class="has-text-align-center">&nbsp;[ COURSE_CARD  slug = "Corso-Y" ]&nbsp;</p>');
    expect(corsi(p)).toEqual(["corso-y"]);
    expect(testo(p)).toBe("");
  });

  it("più schede, anche dello stesso corso, nell'ordine del testo", () => {
    const p = dividiPerSchede('<p>[course_card slug="a"]</p><h2>T</h2><p>[course_card slug="b"]</p><p>x</p><p>[course_card slug="a"]</p>');
    expect(corsi(p)).toEqual(["a", "b", "a"]);
    expect(p.map((x) => x.tipo)).toEqual(["corso", "html", "corso", "html", "corso"]);
  });

  it("marcatore in un elenco o in una citazione: niente scheda e niente testo grezzo", () => {
    const html = '<ul><li>[course_card slug="a"]</li></ul><blockquote><p>[course_card slug="b"]</p></blockquote><p>Fine.</p>';
    const p = dividiPerSchede(html);
    expect(corsi(p)).toEqual([]);
    expect(testo(p)).not.toContain("course_card");
    expect(testo(p)).toContain("<p>Fine.</p>");
  });

  it("marcatore in mezzo a una frase: tolto, la frase resta", () => {
    const p = dividiPerSchede('<p>Leggi [course_card slug="a"] qui.</p>');
    expect(corsi(p)).toEqual([]);
    expect(testo(p)).toBe("<p>Leggi  qui.</p>");
  });

  it("dopo un contenitore chiuso il paragrafo torna al primo livello", () => {
    const p = dividiPerSchede('<div class="wp-block-group"><p>x</p></div><p>[course_card slug="a"]</p>');
    expect(corsi(p)).toEqual(["a"]);
  });

  it("slug non valido (spazi, simboli): niente scheda e niente testo grezzo", () => {
    const p = dividiPerSchede('<p>[course_card slug="../etc/passwd"]</p><p>ok</p>');
    expect(corsi(p)).toEqual([]);
    expect(testo(p)).toBe("<p>ok</p>");
    expect(testo(dividiPerSchede('<p>[course_card]</p><p>[course_card id="3"]</p>'))).toBe("");
  });

  it("articolo senza marcatori: un solo pezzo identico", () => {
    expect(dividiPerSchede("<p>Solo testo.</p>")).toEqual([{ tipo: "html", html: "<p>Solo testo.</p>" }]);
  });

  it("il marcatore sopravvive alla sanificazione dell'HTML di WordPress", () => {
    const san = sanificaHtml('<p>A</p>\n<p>[course_card slug=&#8221;iso-14001&#8243;]</p>\n<p>B</p>');
    expect(corsi(dividiPerSchede(san))).toEqual(["iso-14001"]);
  });
});

describe("articoli gia' pubblicati e casi limite", () => {
  it("senza marcatori il contenuto resta identico, paragrafi vuoti compresi", () => {
    const html = '<p>A</p>\n<p>&nbsp;</p>\n<p></p>\n<div class="x"><p>B</p></div>\n';
    expect(dividiPerSchede(html)).toEqual([{ tipo: "html", html }]);
  });

  it("con un marcatore, i paragrafi vuoti messi dal redattore restano", () => {
    const html = sanificaHtml('<p>A</p><p>&nbsp;</p><p>[course_card slug="a"]</p><p>B</p>');
    expect(testo(dividiPerSchede(html))).toBe(sanificaHtml("<p>A</p><p>&nbsp;</p><p>B</p>"));
    expect(testo(dividiPerSchede(html))).toMatch(/<p>(&nbsp;|\u00a0)<\/p>/);
  });

  it("due marcatori nello stesso paragrafo: nessuna scheda, nessun testo grezzo, nessun paragrafo vuoto", () => {
    const p = dividiPerSchede('<p>[course_card slug="a"]<br />\n[course_card slug="b"]</p><p>ok</p>');
    expect(corsi(p)).toEqual([]);
    expect(testo(p)).toBe("<p>ok</p>");
  });

  it("articolo fatto solo di un corso inesistente: nessun pezzo, quindi niente testo grezzo", () => {
    expect(componiPezzi(dividiPerSchede('<p>[course_card slug="x"]</p>'), new Map([["x", null]]))).toEqual([]);
  });

  it("migliaia di spazi indivisibili in un paragrafo: risposta immediata", () => {
    const t0 = performance.now();
    const spazi = "\u00a0".repeat(3000) + "&nbsp;".repeat(1000);
    const p = dividiPerSchede(`<p>${spazi}x</p><p>${spazi}[course_card slug="a"]${spazi}y</p><p>[course_card slug="b"]</p>`);
    expect(corsi(p)).toEqual(["b"]);
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it("estratto tagliato a meta' del marcatore", () => {
    expect(senzaMarcatori("Intro. [course_card slug=”audit")).toBe("Intro.");
    expect(senzaMarcatori("Intro. [course_card slug=”audit […]")).toBe("Intro.");
    expect(senzaMarcatori("Testo con [parentesi] normali.")).toBe("Testo con [parentesi] normali.");
  });
});

describe("componiPezzi", () => {
  it("corso inesistente: sparisce, l'HTML ai lati si riunisce, posizioni contigue", () => {
    const pezzi = dividiPerSchede('<p>1</p><p>[course_card slug="a"]</p><p>2</p><p>[course_card slug="x"]</p><p>3</p><p>[course_card slug="b"]</p>');
    const schede = new Map<string, { slug: string } | null>([["a", { slug: "a" }], ["x", null], ["b", { slug: "b" }]]);
    expect(componiPezzi(pezzi, schede)).toEqual([
      { tipo: "html", html: "<p>1</p>" },
      { tipo: "corso", scheda: { slug: "a" }, posizione: 1 },
      { tipo: "html", html: "<p>2</p><p>3</p>" },
      { tipo: "corso", scheda: { slug: "b" }, posizione: 2 },
    ]);
  });
});

describe("metadati Yoast", () => {
  it("la descrizione ricavata da Yoast dal testo non porta il marcatore", async () => {
    const { seoDaYoast } = await import("../features/blog/seo");
    const s = seoDaYoast({ description: 'Guida. [course_card slug=”iso-9001″] Altro.', og_description: "[course_card slug=\"x\"]" }, { slug: "a", cms: "https://cms.x", pubblico: "https://x" });
    expect(s.description).toBe("Guida. Altro.");
    expect(s.ogDescription).toBe("Guida. Altro.");
  });
});

describe("senzaMarcatori", () => {
  it("toglie il marcatore dal testo semplice (estratto, descrizione)", () => {
    expect(senzaMarcatori('Intro. [course_card slug=”iso-9001″] Altro testo.')).toBe("Intro. Altro testo.");
  });
});
