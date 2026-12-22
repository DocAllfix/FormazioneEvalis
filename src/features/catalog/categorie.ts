// Categorie del catalogo: UNICA fonte per sito pubblico, menu, catalogo post-login e admin (09/12/2026).
// L'ordine è quello del menu e dei filtri. `id` = valore di course.category nel DB; il vecchio
// "manageriale" resta come id di "Energia e sostenibilità" per non riscrivere i corsi già pubblicati.
// Una categoria compare nei filtri solo se ha almeno un corso pubblicato.

export type Categoria = { id: string; label: string; desc: string };

export const CATEGORIE: Categoria[] = [
  { id: "auditor", label: "Auditor ISO", desc: "Auditor e Lead Auditor dei sistemi di gestione" },
  { id: "compliance", label: "Compliance", desc: "231, anticorruzione, whistleblowing, antiriciclaggio" },
  { id: "privacy", label: "Privacy", desc: "GDPR per il personale, i manager e gli amministratori" },
  { id: "cybersecurity", label: "Cybersecurity", desc: "IEC 62443, NIS2, DORA, Cyber Resilience Act" },
  { id: "manageriale", label: "Energia e sostenibilità", desc: "ESG, energia, carbon footprint, CBAM, LCA" },
  { id: "sociale", label: "Sociale", desc: "Parità di genere, SA8000, conciliazione vita-lavoro" },
  { id: "ai", label: "Intelligenza Artificiale", desc: "Claude AI, alfabetizzazione IA, skill e connettori" },
  { id: "automotive", label: "Qualità e automotive", desc: "IATF 16949, EN 9100, Core Tools, Lean Six Sigma, strumenti della qualità" },
  { id: "alimentare", label: "Sicurezza alimentare", desc: "FSSC 22000, BRCGS, IFS, HACCP, allergeni, tracciabilità" },
  { id: "mestieri", label: "Mestieri e professioni", desc: "Qualifiche tecniche e professionali" },
];

export function etichettaCategoria(id: string | null | undefined): string {
  return CATEGORIE.find((c) => c.id === id)?.label ?? "Corso";
}

export function ordineCategoria(id: string | null | undefined): number {
  const i = CATEGORIE.findIndex((c) => c.id === id);
  return i === -1 ? CATEGORIE.length : i;
}
