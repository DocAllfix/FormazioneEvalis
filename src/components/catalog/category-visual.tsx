// Trattamento visivo per categoria. Usato come fallback quando il corso non ha un'immagine.
// Dal 12/12/2026 ogni categoria ha il suo colore, lo stesso delle slide e delle copertine
// (scripts/produzione/_temi-categoria.mjs): l'arancione resta ad Auditor ISO e al marchio.

import { Award, BookOpen, Cog, HardHat, Landmark, Leaf, Lock, Scale, ShieldCheck, Sparkles, Users, UtensilsCrossed, Wrench, type LucideIcon } from "lucide-react";

export type CategoryVisual = { label: string; gradient: string; Icon: LucideIcon };

const MAP: Record<string, CategoryVisual> = {
  auditor: { label: "Auditor ISO", gradient: "from-[#EA5A0C] to-[#B23E08]", Icon: Award },
  ai: { label: "Intelligenza Artificiale", gradient: "from-[#6544C4] to-[#1E1940]", Icon: Sparkles },
  mestieri: { label: "Mestieri e professioni", gradient: "from-[#5F6B1E] to-[#1E2210]", Icon: Wrench },
  automotive: { label: "Qualità e automotive", gradient: "from-[#4A5361] to-[#1D1F23]", Icon: Cog },
  alimentare: { label: "Sicurezza alimentare", gradient: "from-[#A14A26] to-[#2A1A14]", Icon: UtensilsCrossed },
  compliance: { label: "Compliance", gradient: "from-[#2E4FB8] to-[#1A1F2E]", Icon: Scale },
  privacy: { label: "Privacy", gradient: "from-[#86367E] to-[#3D1A3A]", Icon: Lock },
  cybersecurity: { label: "Cybersecurity", gradient: "from-[#0E7490] to-[#15293C]", Icon: ShieldCheck },
  manageriale: { label: "Energia e sostenibilità", gradient: "from-[#2D7A4B] to-[#14261B]", Icon: Leaf },
  sociale: { label: "Sociale", gradient: "from-[#7A5F00] to-[#2E2A26]", Icon: Users },
  bancario: { label: "Settore bancario", gradient: "from-[#B45309] to-[#78350F]", Icon: Landmark },
  sicurezza: { label: "Sicurezza", gradient: "from-[#E0520C] to-[#9A3412]", Icon: HardHat },
};

const DEFAULT: CategoryVisual = { label: "Corso", gradient: "from-[#9A6B3F] to-[#5C4327]", Icon: BookOpen };

export function categoryVisual(category: string | null): CategoryVisual {
  return (category && MAP[category]) || DEFAULT;
}
