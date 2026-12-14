// Dati della scheda corso dentro gli articoli del blog (14/12/2026). Stessa fonte della pagina del
// corso in catalogo (getPublicCourseBySlug): nessun dato copiato in WordPress. Stessa cache del
// catalogo (60 secondi, etichetta "catalog"): quando cambiano prezzo, immagine o titolo di un corso,
// la scheda negli articoli si aggiorna da sola come il catalogo.

import { unstable_cache } from "next/cache";
import { getPublicCourseBySlug } from "./queries";
import { etichettaCategoria } from "./categorie";

export type SchedaCorsoBlog = {
  id: string;
  slug: string;
  titolo: string;
  categoria: string;
  immagine: string | null;
  ore: number | null;
  moduli: number;
  priceCents: number | null;
  listPriceCents: number | null;
  currency: string | null;
};

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]{0,199}$/;

async function _schedaCorsoBlog(slug: string): Promise<SchedaCorsoBlog | null> {
  if (!SLUG_VALIDO.test(slug)) return null;
  const c = await getPublicCourseBySlug(slug); // solo corsi globali PUBBLICATI
  if (!c?.slug) return null;
  return {
    id: c.id,
    slug: c.slug,
    // come la card del catalogo: il nome senza il sottotitolo dopo la lineetta
    titolo: c.title.split("—")[0].trim(),
    categoria: etichettaCategoria(c.category),
    immagine: c.imageUrl,
    ore: c.durationHours,
    moduli: c.modules,
    priceCents: c.priceCents,
    listPriceCents: c.listPriceCents,
    currency: c.currency,
  };
}

/** Scheda di un corso pubblicato per slug, o null se inesistente o non pubblicato. */
export const schedaCorsoBlog = unstable_cache(_schedaCorsoBlog, ["catalog:blog-card"], {
  revalidate: 60,
  tags: ["catalog"],
});
