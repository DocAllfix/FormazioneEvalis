import Catalogo from "@/components/pages/Catalogo";
import { listVetrina } from "@/features/catalog/vetrina";
import { listActiveBundles } from "@/features/catalog/queries";

export const metadata = {
  title: "Catalogo corsi — Evalis",
  description:
    "Esplora i corsi professionali: Auditor ISO, compliance, privacy, cybersecurity, energia e sostenibilità, sociale, intelligenza artificiale, mestieri e professioni. Preparazione online, esame e certificato verificabile.",
};

// Catalogo PUBBLICO (pre-login): vetrina marketing CON i prezzi, come l'area riservata.
// I corsi arrivano dal DB (pubblicati).
// L'acquisto vero resta nell'area riservata: il prezzo porta alla registrazione e poi lì.
export default async function Page() {
  const [corsi, bundles] = await Promise.all([listVetrina(), listActiveBundles()]);
  return <Catalogo corsi={corsi} bundles={bundles} />;
}
