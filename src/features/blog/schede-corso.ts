// Schede corso dentro gli articoli del blog (14/12/2026).
//
// Il redattore scrive in WordPress, in un paragrafo da solo:   [course_card slug="slug-del-corso"]
// Qui il contenuto (HTML GIA' SANIFICATO) viene diviso in pezzi: HTML normale e posti-scheda, nello
// stesso ordine del testo. La pagina mette al posto di ogni posto-scheda la scheda vera, letta dal
// catalogo. Funzioni PURE: nessuna rete, verificabili con un articolo finto.
//
// Tolleranze volute, perche' l'HTML che arriva da WordPress non e' quello scritto dal redattore:
//  - le virgolette: WordPress le trasforma in “ ” ″ o nelle loro entita' (&#8220; &#8221; &#8243;),
//    la sanificazione puo' rendere &quot;; sono accettate anche le singole e lo slug senza virgolette;
//  - spazi, &nbsp; e maiuscole nel nome del marcatore.
// Regola: la scheda compare solo se il marcatore e' DA SOLO in un paragrafo al primo livello del
// testo. Un marcatore dentro un elenco, una citazione, una tabella o in mezzo a una frase non
// diventa scheda (spezzerebbe l'HTML che lo contiene), ma non resta mai visibile come testo grezzo.

/** Un pezzo del contenuto, in ordine: HTML da mostrare o posto per una scheda corso. */
export type PezzoArticolo = { tipo: "html"; html: string } | { tipo: "corso"; slug: string };

const VIRGOLETTE = String.raw`(?:"|'|&quot;|&#0?34;|&#0?39;|&#8216;|&#8217;|&#8220;|&#8221;|&#8242;|&#8243;|[‘’“”″′])?`;
// `\s` comprende gia' lo spazio indivisibile: non ripeterlo, due alternative uguali fanno esplodere il confronto
const SPAZIO = String.raw`(?:\s|&nbsp;|&#160;)`;
// slug come quelli del catalogo: minuscole, cifre e trattini
const MARCATORE = String.raw`\[\s*course_card${SPAZIO}+slug${SPAZIO}*=${SPAZIO}*${VIRGOLETTE}([a-z0-9][a-z0-9-]{0,199})${VIRGOLETTE}${SPAZIO}*\]`;

/** Qualunque marcatore, anche scritto male (slug non valido, attributi diversi): per toglierlo
 * dove non diventa scheda. Il redattore non deve mai vedere pubblicato il testo grezzo. */
const RE_OVUNQUE = /\[\s*course_card\b[^\]]{0,300}\]/gi;
/** Un paragrafo che contiene SOLO marcatori, anche scritti male: si toglie per intero, senza
 * lasciare un paragrafo vuoto al suo posto. */
const RE_PARAGRAFO_SOLO_MARCATORI = new RegExp(
  String.raw`<p(?:\s[^>]*)?>(?:${SPAZIO}|<br\s*/?>)*(?:\[\s*course_card\b[^\]]{0,300}\](?:${SPAZIO}|<br\s*/?>)*)+</p>`,
  "gi",
);
/** Marcatore troncato: gli estratti automatici tagliano il testo e puo' mancare la parentesi. */
const RE_TRONCATO = /\[\s*course_card\b[^\]]*$/i;
/** Il marcatore da solo nel suo paragrafo. */
const RE_PARAGRAFO = new RegExp(String.raw`<p(?:\s[^>]*)?>${SPAZIO}*${MARCATORE}${SPAZIO}*(?:<br\s*/?>)?${SPAZIO}*</p>`, "gi");

// contenitori dentro cui un paragrafo NON e' al primo livello
const CONTENITORI = ["div", "blockquote", "ul", "ol", "li", "table", "figure", "section", "td", "th", "details"];

/** Il paragrafo che inizia in `pos` sta al primo livello del testo (nessun contenitore aperto prima)? */
function alPrimoLivello(html: string, pos: number): boolean {
  const prima = html.slice(0, pos);
  for (const t of CONTENITORI) {
    const aperti = (prima.match(new RegExp(`<${t}(?:\\s[^>]*)?>`, "gi")) ?? []).length;
    const chiusi = (prima.match(new RegExp(`</${t}\\s*>`, "gi")) ?? []).length;
    if (aperti !== chiusi) return false;
  }
  return true;
}

/** Toglie i marcatori che non diventano scheda. I paragrafi vuoti messi dal redattore restano. */
function togliMarcatori(html: string): string {
  return html.replace(RE_PARAGRAFO_SOLO_MARCATORI, "").replace(RE_OVUNQUE, "");
}

/** Divide l'HTML dell'articolo in pezzi HTML e posti-scheda, nell'ordine del testo. */
export function dividiPerSchede(html: string): PezzoArticolo[] {
  // senza marcatori il contenuto resta IDENTICO: gli articoli gia' pubblicati non cambiano di una virgola
  if (!/course_card/i.test(html)) return [{ tipo: "html", html }];
  const pezzi: PezzoArticolo[] = [];
  const aggiungiHtml = (h: string) => {
    const pulito = togliMarcatori(h);
    if (pulito.trim()) pezzi.push({ tipo: "html", html: pulito });
  };
  let da = 0;
  for (const m of html.matchAll(RE_PARAGRAFO)) {
    const i = m.index ?? 0;
    if (!alPrimoLivello(html, i)) continue; // annidato: lo togliera' togliMarcatori
    aggiungiHtml(html.slice(da, i));
    pezzi.push({ tipo: "corso", slug: m[1].toLowerCase() });
    da = i + m[0].length;
  }
  aggiungiHtml(html.slice(da));
  return pezzi;
}

/** Testo semplice senza marcatori (estratto, descrizione, conteggio parole). */
export function senzaMarcatori(testo: string): string {
  if (!/course_card/i.test(testo)) return testo.trim();
  return testo.replace(RE_OVUNQUE, "").replace(RE_TRONCATO, "").replace(/\s+/g, " ").trim();
}

/**
 * Pezzi pronti per la pagina: i posti-scheda di corsi inesistenti o non pubblicati spariscono e
 * l'HTML ai lati si riunisce; ogni scheda riceve la sua posizione nell'articolo (1, 2, 3…).
 */
export function componiPezzi<S>(
  pezzi: PezzoArticolo[],
  schede: Map<string, S | null>,
): Array<{ tipo: "html"; html: string } | { tipo: "corso"; scheda: S; posizione: number }> {
  const out: Array<{ tipo: "html"; html: string } | { tipo: "corso"; scheda: S; posizione: number }> = [];
  let posizione = 0;
  for (const p of pezzi) {
    if (p.tipo === "corso") {
      const s = schede.get(p.slug);
      if (s) out.push({ tipo: "corso", scheda: s, posizione: ++posizione });
      continue;
    }
    const ultimo = out[out.length - 1];
    if (ultimo?.tipo === "html") ultimo.html += p.html;
    else out.push({ tipo: "html", html: p.html });
  }
  return out;
}
