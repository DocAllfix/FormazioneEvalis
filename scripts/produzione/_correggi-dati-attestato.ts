// Corregge, su richiesta del titolare all'assistenza, codice fiscale, data o luogo di nascita
// quando l'attestato esiste già ma è ancora in attesa di revisione (correggiAnagraficaAttestato:
// stessi controlli del Profilo, compresa la data che deve coincidere col codice fiscale; profilo e
// dati fissati sull'attestato insieme; evento `certificate-data-corrected` nel registro).
// Un attestato approvato o emesso si rifiuta. Non tocca nome, iscrizioni, avanzamento.
// Senza --esegui mostra soltanto i dati attuali e quelli nuovi, già controllati.
// Uso: npx tsx scripts/produzione/_correggi-dati-attestato.ts [--prod] <email> --cf <codice-fiscale>
//        --nascita AAAA-MM-GG --luogo "<comune>" --operatore <email-staff> --motivo "<testo>" [--esegui]
const args = process.argv.slice(2);
if (args.includes("--prod")) {
  const { config } = await import("dotenv");
  config();
  if (!process.env.PROD_DATABASE_URL) { console.error("PROD_DATABASE_URL non impostata"); process.exit(1); }
  process.env.DATABASE_URL = process.env.PROD_DATABASE_URL; // prima di importare il client
}
const valore = (nome: string) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined; };
const opzioni = ["--cf", "--nascita", "--luogo", "--operatore", "--motivo"];
const [email] = args.filter((a, i) => !a.startsWith("--") && !opzioni.includes(args[i - 1]));
const operatore = valore("--operatore") ?? "";
const motivo = valore("--motivo") ?? "";
if (!email || !operatore.trim() || !motivo.trim()) {
  console.error("Uso: _correggi-dati-attestato.ts [--prod] <email> --cf ... --nascita AAAA-MM-GG --luogo \"...\" --operatore <email> --motivo \"...\" [--esegui]");
  process.exit(2);
}

await import("dotenv/config");
const { eq } = await import("drizzle-orm");
const { db } = await import("@/lib/db");
const { user, certificate, enrollment, course } = await import("@/lib/db/schema");
const { validaAnagrafica, leggiAnagrafica, correggiAnagraficaAttestato } = await import("@/features/certificates/anagrafica");

const input = { codiceFiscale: valore("--cf"), dataNascita: valore("--nascita"), luogoNascita: valore("--luogo") };
const v = validaAnagrafica(input);
if (!v.ok) { console.error(v.errore); process.exit(1); }

const [u] = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.email, email)).limit(1);
if (!u) { console.error(`account ${email} non trovato`); process.exit(1); }
const certs = await db
  .select({ number: certificate.number, status: certificate.status, cf: certificate.codiceFiscale, data: certificate.dataNascita, luogo: certificate.luogoNascita, corso: course.title })
  .from(certificate)
  .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
  .innerJoin(course, eq(course.id, enrollment.courseId))
  .where(eq(enrollment.userId, u.id));

console.log(`${u.name} <${email}> · ${args.includes("--prod") ? "PRODUZIONE" : "sviluppo"}`);
console.log(`  profilo:   ${JSON.stringify(await leggiAnagrafica(u.id, { platformAdmin: true }))}`);
for (const c of certs) console.log(`  attestato: ${c.number} · ${c.status} · ${c.corso} · ${JSON.stringify({ codiceFiscale: c.cf, dataNascita: c.data, luogoNascita: c.luogo })}`);
console.log(`  →  nuovi:  ${JSON.stringify(v.dati)}`);
const fermi = certs.filter((c) => c.status !== "ready_for_review");
if (fermi.length) { console.error(`\nattestato già approvato o emesso (${fermi.map((c) => c.number).join(", ")}): non si corregge da qui`); process.exit(1); }
if (!args.includes("--esegui")) { console.log("\nProva: niente scritto. Aggiungi --esegui."); process.exit(0); }

const esito = await correggiAnagraficaAttestato({ userId: u.id, input, operatore, motivo });
console.log(`\n  ✔ corretti ${esito.campi.join(", ")} · attestati ${esito.certificati.join(", ") || "nessuno"}`);
console.log(`  profilo ora: ${JSON.stringify(await leggiAnagrafica(u.id, { platformAdmin: true }))}`);
process.exit(0);
export {};
