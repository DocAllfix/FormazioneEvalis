// Trattamento visivo per categoria (famiglia calda Ambra). Usato come fallback quando
// il corso non ha un'immagine, e per i badge/accent. Niente colori fuori brand.

import { Award, BookOpen, HardHat, Landmark, Leaf, Lock, Scale, ShieldCheck, Sparkles, Users, Wrench, type LucideIcon } from "lucide-react";

export type CategoryVisual = { label: string; gradient: string; Icon: LucideIcon };

const MAP: Record<string, CategoryVisual> = {
  auditor: { label: "Auditor ISO", gradient: "from-[#EA5A0C] to-[#B23E08]", Icon: Award },
  ai: { label: "Intelligenza Artificiale", gradient: "from-[#D97706] to-[#7C2D12]", Icon: Sparkles },
  mestieri: { label: "Mestieri e professioni", gradient: "from-[#C2410C] to-[#7C2D12]", Icon: Wrench },
  compliance: { label: "Compliance", gradient: "from-[#B45309] to-[#7C2D12]", Icon: Scale },
  privacy: { label: "Privacy", gradient: "from-[#C2410C] to-[#9A3412]", Icon: Lock },
  cybersecurity: { label: "Cybersecurity", gradient: "from-[#9A3412] to-[#451A03]", Icon: ShieldCheck },
  manageriale: { label: "Energia e sostenibilità", gradient: "from-[#D97706] to-[#92400E]", Icon: Leaf },
  sociale: { label: "Sociale", gradient: "from-[#EA580C] to-[#9A3412]", Icon: Users },
  bancario: { label: "Settore bancario", gradient: "from-[#B45309] to-[#78350F]", Icon: Landmark },
  sicurezza: { label: "Sicurezza", gradient: "from-[#E0520C] to-[#9A3412]", Icon: HardHat },
};

const DEFAULT: CategoryVisual = { label: "Corso", gradient: "from-[#9A6B3F] to-[#5C4327]", Icon: BookOpen };

export function categoryVisual(category: string | null): CategoryVisual {
  return (category && MAP[category]) || DEFAULT;
}
