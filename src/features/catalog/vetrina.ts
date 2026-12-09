// Vetrina marketing (landing + /catalogo): corsi auditor pubblicati dal DB, ordinati
// come il percorso reale — propedeutico 19011 → percorsi ISO → aggiornamenti in coda.
// Riusa la cache di listPublishedCourses (revalidate 60s).
// Porta anche il prezzo: chi arriva dalla landing deve vederlo prima di registrarsi, come
// nell'area riservata. `id` serve a riportarlo alla scheda del corso dopo la registrazione.

import { listPublishedCourses, type CatalogCourse } from "./queries";
import { ordineCategoria } from "./categorie";

export type VetrinaCourse = {
  id: string;
  slug: string;
  title: string;
  description: string;
  durationHours: number | null;
  imageUrl: string | null;
  priceCents: number | null;
  listPriceCents: number | null;
  currency: string | null;
  category: string | null;
};

function vetrina(c: CatalogCourse): VetrinaCourse {
  return {
    id: c.id,
    slug: c.slug as string,
    title: c.title,
    description: c.description ?? "",
    durationHours: c.durationHours,
    imageUrl: c.imageUrl,
    priceCents: c.priceCents,
    listPriceCents: c.listPriceCents,
    currency: c.currency,
    category: c.category,
  };
}

const ORDINE_ISO = ["9001", "14001", "45001", "27001", "22000", "50001", "37001", "39001", "42001"];

function rank(slug: string): number {
  if (slug.includes("19011")) return 0; // propedeutico, sempre primo
  if (slug.startsWith("aggiornamento")) return 99; // aggiornamenti in coda
  const m = slug.match(/\d{4,5}/);
  const i = m ? ORDINE_ISO.indexOf(m[0]) : -1;
  return i === -1 ? 50 : i + 1;
}

// Quando la stessa norma è in catalogo in due edizioni, la più recente va mostrata per prima
// (l'edizione precedente resta acquistabile, ma non è quella che si consiglia a chi arriva).
function edizione(slug: string): number {
  const m = slug.match(/20\d\d/);
  return m ? Number(m[0]) : 0;
}

// Ordine dentro la categoria: auditor come il percorso reale (19011 → norme ISO → aggiornamenti,
// edizione più recente prima); IA dal base all'avanzato; ESG ed Energy in testa alla loro area; il resto per titolo.
const ordineManageriale = (slug: string) => (slug.startsWith("esg") ? 0 : slug.startsWith("energy") ? 1 : 2);
function ordineInterno(a: CatalogCourse, b: CatalogCourse): number {
  const sa = a.slug as string, sb = b.slug as string;
  if (a.category === "auditor") return rank(sa) - rank(sb) || edizione(sb) - edizione(sa) || a.title.localeCompare(b.title, "it");
  if (a.category === "ai") return (sa.includes("operativo") ? 0 : 1) - (sb.includes("operativo") ? 0 : 1) || a.title.localeCompare(b.title, "it");
  if (a.category === "manageriale") return ordineManageriale(sa) - ordineManageriale(sb) || a.title.localeCompare(b.title, "it");
  return a.title.localeCompare(b.title, "it");
}

// Vetrina unica (09/12/2026): tutti i corsi pubblicati con la loro categoria, nell'ordine delle categorie
// (categorie.ts) e poi nell'ordine interno. Sostituisce le quattro liste fisse per area.
export async function listVetrina(): Promise<VetrinaCourse[]> {
  const all = await listPublishedCourses();
  return all
    .filter((c) => !!c.slug)
    .sort((a, b) => ordineCategoria(a.category) - ordineCategoria(b.category) || ordineInterno(a, b))
    .map(vetrina);
}
