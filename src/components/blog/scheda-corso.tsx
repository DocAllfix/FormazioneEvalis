"use client";

// Scheda corso dentro un articolo del blog, al posto del marcatore [course_card slug="..."].
// Stesso linguaggio grafico della card del catalogo (bordo, raggio, colori, prezzo), in formato
// orizzontale perche' vive in mezzo al testo; in colonna sul telefono. Tutta la scheda e' un link
// alla pagina del corso in catalogo.
//
// Click → evento GA4 `course_card_click`. `window.gtag` esiste sempre (lo definisce il layout per
// il consenso predefinito), ma GA4 si carica solo dopo il consenso alle statistiche: senza
// consenso l'evento resta nel dataLayer del browser e non parte nessuna richiesta verso Google.

import Link from "next/link";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { PrezzoCorso, hasLaunchPrice } from "@/components/catalog/prezzo-corso";
import type { SchedaCorsoBlog } from "@/features/catalog/scheda-blog";

type Props = {
  scheda: SchedaCorsoBlog;
  /** posizione della scheda nell'articolo: 1 = la prima */
  posizione: number;
  articolo: string;
  /** cluster editoriale dell'articolo (la sua categoria nel blog) */
  cluster: string;
};

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function SchedaCorso({ scheda: s, posizione, articolo, cluster }: Props) {
  const traccia = () => {
    window.gtag?.("event", "course_card_click", {
      course_id: s.id,
      course_slug: s.slug,
      course_name: s.titolo,
      article_slug: articolo,
      cluster: cluster || "(nessuno)",
      card_position: posizione,
    });
  };

  return (
    <Link
      href={`/catalogo/${s.slug}`}
      onClick={traccia}
      data-course-card={s.slug}
      aria-label={`${s.titolo} — scopri il corso`}
      className="group my-10 flex flex-col overflow-hidden rounded-2xl border border-[#EAE4DB] bg-white text-left no-underline transition-all duration-200 hover:-translate-y-[3px] hover:border-primary hover:shadow-[0_12px_32px_rgba(26,18,9,0.12)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex-row"
    >
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-gradient-to-br from-[#F5EFE6] to-[#EAD9C5] sm:aspect-auto sm:w-[38%]">
        {s.immagine ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={s.immagine}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : null}
        {hasLaunchPrice(s) ? (
          <span className="absolute right-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            Prezzo lancio
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
        <span className="self-start rounded-full bg-[#FEF0EB] px-3 py-1 text-[11px] font-medium text-[#C03E08]">
          {s.categoria}
        </span>
        <p className="mt-3 font-heading text-lg leading-snug text-near-black transition-colors duration-200 group-hover:text-primary sm:text-xl">
          {s.titolo}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#766E66]">
          {s.ore ? (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary" />
              {s.ore} ore
            </span>
          ) : null}
          {s.moduli > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              {s.moduli === 1 ? "1 modulo" : `${s.moduli} moduli`}
            </span>
          ) : null}
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pt-5">
          <PrezzoCorso c={s} size="sm" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white transition-colors duration-200 group-hover:bg-[#C03E08]">
            Scopri il corso <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
