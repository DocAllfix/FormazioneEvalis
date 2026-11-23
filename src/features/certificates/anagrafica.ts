// Dati anagrafici per il certificato accreditato: codice fiscale, data e luogo di nascita.
// Si chiedono PRIMA dell'esame finale (l'avvio dell'esame li esige lato server, vedi
// features/learner/actions.ts), così a fine corso il committente li riceve già nella mail.
// Bloccati quando esiste un certificato: ciò che il committente ha ricevuto non deve cambiare
// alle sue spalle; per correggerli si passa dall'assistenza.

import { eq, sql } from "drizzle-orm";
import { anagraficaCertificato, certificate, enrollment } from "@/lib/db/schema";
import { withTenant, type TenantCtx } from "@/lib/db/tenant";
import { appendActivity } from "@/features/audit/log";

export type Anagrafica = { codiceFiscale: string; dataNascita: string; luogoNascita: string };

const DISPARI: Record<string, number> = {
  "0": 1, "1": 0, "2": 5, "3": 7, "4": 9, "5": 13, "6": 15, "7": 17, "8": 19, "9": 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
  N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
};
const pari = (c: string) => (c >= "0" && c <= "9" ? c.charCodeAt(0) - 48 : c.charCodeAt(0) - 65);
// formato ufficiale, comprese le lettere di omocodia al posto delle cifre
const FORMATO_CF = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;

/** Codice fiscale italiano valido: formato e carattere di controllo. */
export function codiceFiscaleValido(cf: string): boolean {
  if (!FORMATO_CF.test(cf)) return false;
  let somma = 0;
  for (let i = 0; i < 15; i++) somma += i % 2 === 0 ? DISPARI[cf[i]] : pari(cf[i]);
  return String.fromCharCode(65 + (somma % 26)) === cf[15];
}

const OMOCODIA = "LMNPQRSTUV";
const MESI_CF = "ABCDEHLMPRST";
const cifra = (c: string) => (c >= "0" && c <= "9" ? c : String(OMOCODIA.indexOf(c)));

/** La data "AAAA-MM-GG" ha anno (ultime due cifre), mese e giorno scritti nel codice fiscale, già
 *  valido. Il giorno delle donne è aumentato di 40; anche le cifre di omocodia valgono. PURA. */
export function dataCoerenteConCf(cf: string, data: string): boolean {
  const [a, m, g] = data.split("-");
  const giorno = Number(cifra(cf[9]) + cifra(cf[10]));
  return (
    cifra(cf[6]) + cifra(cf[7]) === a.slice(2) &&
    MESI_CF.indexOf(cf[8]) + 1 === Number(m) &&
    (giorno === Number(g) || giorno - 40 === Number(g))
  );
}

/** Controlla e normalizza quanto scritto dall'utente. Funzione PURA. */
export function validaAnagrafica(
  input: { codiceFiscale?: unknown; dataNascita?: unknown; luogoNascita?: unknown },
  oggi = new Date(),
): { ok: true; dati: Anagrafica } | { ok: false; errore: string } {
  const cf = String(input.codiceFiscale ?? "").replace(/\s+/g, "").toUpperCase();
  if (!codiceFiscaleValido(cf)) return { ok: false, errore: "Il codice fiscale non è valido: controlla di averlo scritto bene." };

  const data = String(input.dataNascita ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  if (!m || !d || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) {
    return { ok: false, errore: "La data di nascita non è valida." };
  }
  const anni = oggi.getUTCFullYear() - d.getUTCFullYear() - (oggi < new Date(Date.UTC(oggi.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())) ? 1 : 0);
  if (+m[1] < 1900 || anni < 14) return { ok: false, errore: "La data di nascita non è valida." };
  if (!dataCoerenteConCf(cf, data)) {
    return { ok: false, errore: "La data di nascita non corrisponde al codice fiscale: controlla giorno, mese e anno." };
  }

  const luogo = String(input.luogoNascita ?? "").replace(/\s+/g, " ").trim();
  if (luogo.length < 2 || luogo.length > 80) return { ok: false, errore: "Indica il luogo di nascita (comune e, se all'estero, lo Stato)." };

  return { ok: true, dati: { codiceFiscale: cf, dataNascita: data, luogoNascita: luogo } };
}

/** "12 marzo 1980": per PDF e mail. */
export function dataNascitaLeggibile(iso: string): string {
  const [a, m, g] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, g)).toLocaleDateString("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

export async function leggiAnagrafica(userId: string, ctx: TenantCtx = { userId }): Promise<Anagrafica | null> {
  return withTenant(ctx, async (tx) => {
    const [r] = await tx
      .select({
        codiceFiscale: anagraficaCertificato.codiceFiscale,
        dataNascita: anagraficaCertificato.dataNascita,
        luogoNascita: anagraficaCertificato.luogoNascita,
      })
      .from(anagraficaCertificato)
      .where(eq(anagraficaCertificato.userId, userId))
      .limit(1);
    return r ?? null;
  });
}

type Tx = Parameters<Parameters<typeof withTenant>[1]>[0];

async function haCertificato(tx: Tx, userId: string): Promise<boolean> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(certificate)
    .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
    .where(eq(enrollment.userId, userId));
  return (r?.n ?? 0) > 0;
}

/** Lucchetto per utente, condiviso fra il salvataggio dell'anagrafica e la nascita del
 *  certificato (lifecycle.ts): i due passi non possono incrociarsi. Dura fino a fine transazione. */
export function lucchettoAnagrafica(userId: string) {
  return sql`SELECT pg_advisory_xact_lock(hashtext(${"anagrafica:" + userId}))`;
}

/** I dati sono bloccati se l'utente ha già un certificato (qualunque stato). */
export async function anagraficaBloccata(userId: string, ctx: TenantCtx = { userId }): Promise<boolean> {
  return withTenant(ctx, (tx) => haCertificato(tx, userId));
}

/** Salva (o aggiorna) i dati dell'utente. Rifiuta dati non validi o già usati per un certificato. */
export async function salvaAnagrafica(
  userId: string,
  input: { codiceFiscale?: unknown; dataNascita?: unknown; luogoNascita?: unknown },
): Promise<Anagrafica> {
  const v = validaAnagrafica(input);
  if (!v.ok) throw new Error(v.errore);
  // controllo e salvataggio nella STESSA transazione, sotto il lucchetto: un salvataggio mandato
  // mentre nasce il certificato aspetta, e poi trova i dati già bloccati
  await withTenant({ userId }, async (tx) => {
    await tx.execute(lucchettoAnagrafica(userId));
    if (await haCertificato(tx, userId)) {
      throw new Error("Questi dati sono già stati usati per il tuo certificato: per correggerli scrivi all'assistenza.");
    }
    await tx
      .insert(anagraficaCertificato)
      .values({ userId, ...v.dati })
      .onConflictDoUpdate({ target: anagraficaCertificato.userId, set: { ...v.dati, updatedAt: new Date() } });
  });
  return v.dati;
}

/**
 * Correzione dello STAFF, su richiesta del titolare all'assistenza, quando il certificato esiste
 * già ma non è ancora approvato né emesso (in attesa di revisione): profilo e dati fissati sui
 * certificati cambiano insieme, con gli stessi controlli del Profilo. Un certificato approvato o
 * emesso si rifiuta (lì serve la rifirma del PDF). Nel registro, per ogni certificato, l'evento
 * `certificate-data-corrected` con i CAMPI cambiati, l'operatore e il motivo: i valori no, perché
 * il registro non si cancella e non deve conservare dati personali.
 */
export async function correggiAnagraficaAttestato(params: {
  userId: string;
  input: { codiceFiscale?: unknown; dataNascita?: unknown; luogoNascita?: unknown };
  operatore: string;
  motivo: string;
}): Promise<{ prima: Anagrafica | null; dopo: Anagrafica; campi: string[]; certificati: string[] }> {
  const v = validaAnagrafica(params.input);
  if (!v.ok) throw new Error(v.errore);
  const operatore = params.operatore.trim();
  const motivo = params.motivo.trim();
  if (!operatore || !motivo) throw new Error("Operatore e motivo sono obbligatori.");
  return withTenant({ platformAdmin: true }, async (tx) => {
    await tx.execute(lucchettoAnagrafica(params.userId));
    const certs = await tx
      .select({ id: certificate.id, status: certificate.status, number: certificate.number, organizationId: enrollment.organizationId })
      .from(certificate)
      .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
      .where(eq(enrollment.userId, params.userId));
    const fermi = certs.filter((c) => c.status !== "ready_for_review");
    if (fermi.length) {
      throw new Error(`certificato ${fermi.map((c) => `${c.number} (${c.status})`).join(", ")} già approvato o emesso: i dati non si correggono da qui`);
    }
    const [prima] = await tx
      .select({
        codiceFiscale: anagraficaCertificato.codiceFiscale,
        dataNascita: anagraficaCertificato.dataNascita,
        luogoNascita: anagraficaCertificato.luogoNascita,
      })
      .from(anagraficaCertificato)
      .where(eq(anagraficaCertificato.userId, params.userId))
      .limit(1);
    const campi = (Object.keys(v.dati) as (keyof Anagrafica)[]).filter((k) => prima?.[k] !== v.dati[k]);
    if (campi.length === 0) throw new Error("I dati sono già questi: niente da correggere.");
    await tx
      .insert(anagraficaCertificato)
      .values({ userId: params.userId, ...v.dati })
      .onConflictDoUpdate({ target: anagraficaCertificato.userId, set: { ...v.dati, updatedAt: new Date() } });
    for (const c of certs) {
      await tx.update(certificate).set({ ...v.dati, updatedAt: new Date() }).where(eq(certificate.id, c.id));
      await appendActivity(tx, {
        organizationId: c.organizationId,
        userId: params.userId,
        verb: "certificate-data-corrected",
        object: `certificate:${c.id}`,
        payload: { number: c.number, campi, operatore, motivo },
      });
    }
    return { prima: prima ?? null, dopo: v.dati, campi, certificati: certs.map((c) => c.number ?? c.id) };
  });
}
