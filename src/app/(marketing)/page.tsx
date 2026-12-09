import Home from "@/components/pages/Home";
import { listVetrina } from "@/features/catalog/vetrina";
import { listActiveBundles } from "@/features/catalog/queries";
import { opinioniPubbliche, mediaRecensioni } from "@/features/recensioni/pubbliche";
import { MIN_OPINIONI_LANDING } from "@/features/recensioni/regole";

export const metadata = {
  title: "Evalis — Certifica le tue competenze professionali",
  description:
    "Preparazione online, esame di verifica e certificato verificabile con QR. Auditor ISO, compliance, privacy, cybersecurity, sostenibilità, intelligenza artificiale e mestieri.",
};

export default async function Page() {
  const [corsi, bundles, opinioni, mediaPiattaforma] = await Promise.all([
    listVetrina(),
    listActiveBundles(),
    // un guasto delle recensioni non deve mai far cadere la landing
    opinioniPubbliche({ soloEvidenza: true, limite: 20 }).catch(() => []),
    mediaRecensioni(null).catch(() => null),
  ]);
  return (
    <Home
      corsi={corsi}
      bundles={bundles}
      opinioni={opinioni.length >= MIN_OPINIONI_LANDING ? opinioni : []}
      mediaPiattaforma={mediaPiattaforma}
    />
  );
}
