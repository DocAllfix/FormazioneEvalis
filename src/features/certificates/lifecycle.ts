// Ciclo di vita del certificato.
//  1. FINE CORSO (automatico, solo se i requisiti sono soddisfatti): nasce il record con numero e
//     QR. È il certificato PROVVISORIO: PDF generato al volo, mai salvato. Partono due mail:
//     all'utente col provvisorio, e al committente coi dati per preparare l'accreditato.
//  2. CERTIFICATO ACCREDITATO (sempre una persona): lo staff carica il PDF accreditato, che
//     sostituisce il provvisorio nell'area privata e parte via mail all'utente. Stesso numero e
//     stesso QR del provvisorio.
//     Corsi con attestato SOLO EVALIS (course.attestatoSoloEvalis): niente PDF da caricare; dopo la
//     verifica lo staff preme un pulsante e la piattaforma genera l'attestato EVALIS definitivo,
//     stesso numero e stesso QR (emettiAttestatoEvalisById). La persona che verifica resta.
//  3. Verifica pubblica per QR o per numero; revoca. Ogni passaggio nella catena di audit.
// Il provvisorio automatico è una scelta esplicita dell'utente (02/10/2026): dichiara sempre di
// esserlo, e il certificato vero resta subordinato alla revisione umana.

import { randomUUID } from "node:crypto";
import { and, desc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { certificate, enrollment, course, user, quiz, quizAttempt, anagraficaCertificato, slide, lesson, module as courseModule, slideProgress } from "@/lib/db/schema";
import { dataNascitaLeggibile, lucchettoAnagrafica } from "./anagrafica";
import { isReadyForCertificate } from "./readiness";
import { buildCertificatePdf } from "./pdf";
import { buildAttestatoEvalisPdf } from "./attestato-evalis-pdf";
import { buildAttestatoFrequenzaProfittoPdf, CORSI_FREQUENZA_PROFITTO } from "./attestato-frequenza-profitto-pdf";
import { COMPANY } from "@/lib/legal/company";
import {
  destinatarioCommittente,
  mailAccreditatoUtente,
  mailAttestatoEvalisUtente,
  mailAttestatoEvalisFirmato,
  mailProvvisorioCommittente,
  mailProvvisorioUtente,
  nomeFileCertificato,
  type DatiCertificato,
} from "./notifiche";
import { appendActivity, auditContextFromEnrollment } from "@/features/audit/log";
import { signedCertificateUrl, linkCaricamentoCertificato, leggiCertificatoPdf, deleteCertificatePdf, uploadCertificatePdf, caricaPdfCertificatoA, PERCORSO_FIRMA_EVALIS } from "@/lib/supabase/storage";
import { inviaEmailConAllegati } from "@/lib/email/resend";
import { requirePlatformAdmin, requireSession, isPlatformAdmin } from "@/features/auth/guards";
import { withTenant, type TenantCtx } from "@/lib/db/tenant";
import { ErroreUtente } from "@/lib/esito";
import { haRecensione } from "@/features/recensioni/recensioni";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Dimensione massima del certificato accreditato caricato. */
export const MAX_ACCREDITATO_BYTES = 20 * 1024 * 1024;

const baseUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

function makeCertificateNumber(date: Date, verifyUuid: string): string {
  return `EVALIS-${date.getFullYear()}-${verifyUuid.slice(0, 8).toUpperCase()}`;
}

function verifyUrlFor(verifyUuid: string): string {
  return `${baseUrl()}/verify/${verifyUuid}`;
}

/**
 * Crea il certificato (provvisorio) SOLO se i requisiti sono soddisfatti. Idempotente (unique
 * enrollment): una seconda chiamata restituisce lo stesso record e NON manda mail.
 * Da chiamare dal layer app (fine esame, pagina Certificati), NON dal quiz engine.
 */
export async function ensureCertificateRecord(
  enrollmentId: string,
  ctx: TenantCtx = {},
): Promise<{ id: string; status: string; number: string | null } | null> {
  const cols = { id: certificate.id, status: certificate.status, number: certificate.number };
  // Un certificato che ESISTE GIÀ non si ricontrolla mai: è stato concesso con le regole del
  // suo momento (per esempio con quiz intermedi esonerati) e una regola nuova non lo tocca.
  const [gia] = await withTenant(ctx, (tx) =>
    tx.select(cols).from(certificate).where(eq(certificate.enrollmentId, enrollmentId)).limit(1),
  );
  if (gia) return gia;

  const readiness = await isReadyForCertificate(enrollmentId, ctx);
  if (!readiness.ready) return null;

  const esito = await withTenant(ctx, (tx) => nasciCertificato(tx, enrollmentId));

  // mail SOLO alla nascita e DOPO il salvataggio: un guasto email non tocca il certificato
  if (esito.nuovo) {
    await inviaMailCompletamento(esito.cert.id, ctx).catch((e) =>
      console.error(`[certificati] mail di completamento non inviate per ${esito.cert.id}`, e),
    );
  }
  return esito.cert;
}

/**
 * RIPRISTINO di uno svolgimento perso (decisione dell'utente, 16/10/2026): per un'iscrizione
 * indicata dallo staff segna completate le slide che non lo sono e fa nascere il provvisorio
 * SENZA il controllo dei requisiti, perché i dati di tracciamento sono andati persi. Non inventa
 * tempi né tentativi d'esame: nel registro resta un evento `completion-restored` con operatore e
 * motivo, così il completamento ripristinato è sempre distinguibile da quello tracciato.
 * L'accreditato resta come sempre subordinato alla revisione umana. Idempotente.
 */
export async function ripristinaCompletamento(
  enrollmentId: string,
  opts: { operatore: string; motivo: string },
): Promise<{ id: string; status: string; number: string | null; nuovo: boolean; slideRipristinate: number }> {
  const esito = await db.transaction(async (tx) => {
    const titolare = await auditContextFromEnrollment(tx, enrollmentId);
    const [enr] = await tx.select({ courseId: enrollment.courseId }).from(enrollment).where(eq(enrollment.id, enrollmentId)).limit(1);
    const slideDelCorso = await tx
      .select({ id: slide.id })
      .from(slide)
      .innerJoin(lesson, eq(lesson.id, slide.lessonId))
      .innerJoin(courseModule, eq(courseModule.id, lesson.moduleId))
      .where(eq(courseModule.courseId, enr.courseId));
    const adesso = new Date();
    // le slide già completate restano come sono; quelle senza riga o non completate si completano
    const ripristinate = slideDelCorso.length === 0 ? [] : await tx
      .insert(slideProgress)
      .values(slideDelCorso.map((s) => ({ enrollmentId, slideId: s.id, completedAt: adesso })))
      .onConflictDoUpdate({
        target: [slideProgress.enrollmentId, slideProgress.slideId],
        set: { completedAt: adesso, updatedAt: adesso },
        setWhere: isNull(slideProgress.completedAt),
      })
      .returning({ id: slideProgress.id });
    await appendActivity(tx, {
      organizationId: titolare.organizationId,
      userId: titolare.userId,
      verb: "completion-restored",
      object: `enrollment:${enrollmentId}`,
      payload: {
        operatore: opts.operatore,
        motivo: opts.motivo,
        slideTotali: slideDelCorso.length,
        slideRipristinate: ripristinate.length,
      },
    });
    const nato = await nasciCertificato(tx, enrollmentId);
    return { ...nato, slideRipristinate: ripristinate.length };
  });

  if (esito.nuovo) {
    await inviaMailCompletamento(esito.cert.id, {}).catch((e) =>
      console.error(`[certificati] mail di completamento non inviate per ${esito.cert.id}`, e),
    );
  }
  return { ...esito.cert, nuovo: esito.nuovo, slideRipristinate: esito.slideRipristinate };
}

/** Nascita del record del certificato (numero, QR, dati del titolare fissati, evento nel
 *  registro). Idempotente. NON controlla i requisiti: lo fa chi la chiama. */
async function nasciCertificato(tx: Tx, enrollmentId: string) {
  const cols = { id: certificate.id, status: certificate.status, number: certificate.number };
  // stesso lucchetto del salvataggio dell'anagrafica: mentre il certificato nasce i dati del
  // titolare non possono cambiare (e viceversa)
  const titolare = await auditContextFromEnrollment(tx, enrollmentId);
  await tx.execute(lucchettoAnagrafica(titolare.userId));
  const [existing] = await tx.select(cols).from(certificate).where(eq(certificate.enrollmentId, enrollmentId)).limit(1);
  if (existing) return { cert: existing, nuovo: false };

  // i dati del titolare si FISSANO qui (sotto il lucchetto dell'anagrafica): da ora il
  // certificato non dipende più dal profilo, che l'utente può modificare
  const [chi] = await tx
    .select({
      learnerName: user.name,
      codiceFiscale: anagraficaCertificato.codiceFiscale,
      dataNascita: anagraficaCertificato.dataNascita,
      luogoNascita: anagraficaCertificato.luogoNascita,
    })
    .from(user)
    .leftJoin(anagraficaCertificato, eq(anagraficaCertificato.userId, user.id))
    .where(eq(user.id, titolare.userId))
    .limit(1);

  // numero e QR nascono qui: provvisorio e accreditato li condividono
  const verifyUuid = randomUUID();
  const inserted = await tx
    .insert(certificate)
    .values({ enrollmentId, status: "ready_for_review", verifyUuid, number: makeCertificateNumber(new Date(), verifyUuid), ...chi })
    .onConflictDoNothing({ target: certificate.enrollmentId })
    .returning(cols);
  if (inserted.length === 0) {
    const [c] = await tx.select(cols).from(certificate).where(eq(certificate.enrollmentId, enrollmentId)).limit(1);
    return { cert: c, nuovo: false };
  }
  await appendActivity(tx, {
    organizationId: titolare.organizationId,
    userId: titolare.userId,
    verb: "certificate-requested",
    object: `certificate:${inserted[0].id}`,
  });
  return { cert: inserted[0], nuovo: true };
}

type DatiCompleti = DatiCertificato & {
  id: string;
  status: string;
  verifyUuid: string;
  pdfPath: string | null;
  enrollmentId: string;
  ownerId: string;
  accreditatoNumero: string | null;
  /** slug del corso: sceglie il modello del provvisorio (CORSI_FREQUENZA_PROFITTO) */
  courseSlug: string | null;
};

/** Tutto ciò che serve a PDF, mail e controlli di un certificato. null se non visibile/inesistente. */
async function datiCertificato(certificateId: string, ctx: TenantCtx): Promise<DatiCompleti | null> {
  if (!UUID.test(certificateId)) return null;
  return withTenant(ctx, async (tx) => {
    const [r] = await tx
      .select({
        id: certificate.id,
        status: certificate.status,
        number: certificate.number,
        verifyUuid: certificate.verifyUuid,
        pdfPath: certificate.pdfPath,
        accreditatoNumero: certificate.accreditatoNumero,
        createdAt: certificate.createdAt,
        enrollmentId: certificate.enrollmentId,
        ownerId: enrollment.userId,
        // i dati fissati sul certificato; dal profilo solo se il certificato non li ha
        learnerName: sql<string>`coalesce(${certificate.learnerName}, ${user.name})`,
        learnerEmail: user.email,
        courseTitle: course.title,
        courseId: course.id,
        courseSlug: course.slug,
        requiredMinutes: course.requiredMinutes,
        soloEvalis: course.attestatoSoloEvalis,
        codiceFiscale: sql<string | null>`coalesce(${certificate.codiceFiscale}, ${anagraficaCertificato.codiceFiscale})`,
        dataNascita: sql<string | null>`coalesce(${certificate.dataNascita}, ${anagraficaCertificato.dataNascita})::text`,
        luogoNascita: sql<string | null>`coalesce(${certificate.luogoNascita}, ${anagraficaCertificato.luogoNascita})`,
      })
      .from(certificate)
      .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
      .innerJoin(user, eq(user.id, enrollment.userId))
      .innerJoin(course, eq(course.id, enrollment.courseId))
      .leftJoin(anagraficaCertificato, eq(anagraficaCertificato.userId, enrollment.userId))
      .where(eq(certificate.id, certificateId))
      .limit(1);
    if (!r) return null;
    const [esame] = await tx
      .select({ punteggio: sql<number | null>`max(${quizAttempt.score})` })
      .from(quizAttempt)
      .innerJoin(quiz, eq(quiz.id, quizAttempt.quizId))
      .where(and(eq(quizAttempt.enrollmentId, r.enrollmentId), eq(quiz.type, "final"), eq(quizAttempt.passed, true)));
    // i certificati nati prima di oggi non hanno numero: si usa la stessa regola dell'emissione
    const number = r.number ?? makeCertificateNumber(r.createdAt, r.verifyUuid);
    return {
      id: r.id,
      status: r.status,
      verifyUuid: r.verifyUuid,
      pdfPath: r.pdfPath,
      accreditatoNumero: r.accreditatoNumero,
      enrollmentId: r.enrollmentId,
      ownerId: r.ownerId,
      learnerName: r.learnerName,
      learnerEmail: r.learnerEmail,
      courseTitle: r.courseTitle,
      requiredMinutes: r.requiredMinutes,
      completatoIl: r.createdAt,
      number,
      verifyUrl: verifyUrlFor(r.verifyUuid),
      punteggio: esame?.punteggio ?? null,
      codiceFiscale: r.codiceFiscale,
      dataNascita: r.dataNascita,
      luogoNascita: r.luogoNascita,
      soloEvalis: r.soloEvalis,
      courseSlug: r.courseSlug,
    };
  });
}

function pdfProvvisorio(d: DatiCompleti): Promise<Uint8Array> {
  // i corsi col modello del committente (FAD-CYB, 30/11/2026): il provvisorio porta le diciture del suo
  // fac-simile «Attestato di frequenza e profitto»; il certificato accreditato CERTIS segue come sempre
  const modello = d.courseSlug ? CORSI_FREQUENZA_PROFITTO[d.courseSlug] : undefined;
  if (modello) {
    const nascita = d.luogoNascita && d.dataNascita ? `nato/a a ${d.luogoNascita} il ${dataNascitaLeggibile(d.dataNascita)}` : "";
    const cf = d.codiceFiscale ? `C.F. ${d.codiceFiscale}` : "";
    return buildAttestatoFrequenzaProfittoPdf({
      learnerName: d.learnerName,
      nascita: [nascita, cf].filter(Boolean).join(" – ") || undefined,
      courseTitle: d.courseTitle,
      codiceCorso: modello.codice,
      contenuti: modello.contenuti,
      prerequisito: modello.prerequisito,
      durataMinuti: d.requiredMinutes,
      punteggio: d.punteggio,
      soglia: modello.soglia,
      issuedAt: d.completatoIl,
      number: d.number,
      verifyUrl: d.verifyUrl,
      luogo: "Aversa (CE)",
      ente: `${COMPANY.legalName.toUpperCase()} – Aversa (CE) – www.${COMPANY.site}`,
    });
  }
  return buildCertificatePdf({
    learnerName: d.learnerName,
    courseTitle: d.courseTitle,
    issuedAt: d.completatoIl,
    number: d.number,
    verifyUrl: d.verifyUrl,
    provvisorio: true,
    soloEvalis: d.soloEvalis,
    ...(d.luogoNascita && d.dataNascita ? { nascita: `nato/a a ${d.luogoNascita} il ${dataNascitaLeggibile(d.dataNascita)}` } : {}),
  });
}

/** Le due mail di fine corso. Il committente le riceve solo dalla produzione vera. */
async function inviaMailCompletamento(certificateId: string, ctx: TenantCtx): Promise<void> {
  const d = await datiCertificato(certificateId, ctx);
  if (!d) return;
  const pdf = await pdfProvvisorio(d);
  const allegati = [{ nome: nomeFileCertificato(d.number, true), contenuto: pdf }];

  const utente = mailProvvisorioUtente(d, baseUrl());
  await inviaEmailConAllegati({ to: d.learnerEmail, ...utente, allegati }).catch((e) =>
    console.error(`[certificati] mail provvisorio all'utente non inviata (${d.number})`, e),
  );

  const committente = destinatarioCommittente();
  const perCommittente = mailProvvisorioCommittente(d, baseUrl());
  if (!committente) {
    console.info(`[certificati] (fuori produzione) mail al committente NON inviata: ${perCommittente.subject}`);
    return;
  }
  await inviaEmailConAllegati({ to: committente, ...perCommittente, allegati });
}

/**
 * Rete di sicurezza: per le iscrizioni dell'utente con l'esame finale superato e nessun
 * certificato, riprova a crearlo (i requisiti si ricontrollano tutti). Recupera chi ha finito
 * mentre mancava un requisito, o chi ha perso la chiamata di fine esame per un errore di rete.
 */
export async function assicuraCertificatiDi(userId: string): Promise<void> {
  const ctx: TenantCtx = { userId };
  const mancanti = await withTenant(ctx, async (tx) =>
    tx
      .selectDistinct({ id: enrollment.id })
      .from(enrollment)
      .innerJoin(quizAttempt, eq(quizAttempt.enrollmentId, enrollment.id))
      .innerJoin(quiz, eq(quiz.id, quizAttempt.quizId))
      .leftJoin(certificate, eq(certificate.enrollmentId, enrollment.id))
      .where(and(eq(enrollment.userId, userId), eq(quiz.type, "final"), eq(quizAttempt.passed, true), isNull(certificate.id))),
  );
  for (const m of mancanti) {
    await ensureCertificateRecord(m.id, ctx).catch((e) => console.error(`[certificati] recupero fallito per ${m.id}`, e));
  }
}

export type StatoFiltro = "tutti" | "attesa" | "accreditati" | "revocati";
const STATO_DB = { attesa: "ready_for_review", accreditati: "issued", revocati: "revoked" } as const;

/** Console staff: tutti i certificati, cercabili per nome, email o numero. */
export async function listCertificatiStaff(filtro: { q?: string; stato?: StatoFiltro } = {}) {
  await requirePlatformAdmin();
  const q = filtro.q?.trim().slice(0, 100);
  const condizioni = [
    q ? or(ilike(user.name, `%${q}%`), ilike(certificate.learnerName, `%${q}%`), ilike(user.email, `%${q}%`), ilike(certificate.number, `%${q}%`), ilike(certificate.accreditatoNumero, `%${q}%`)) : undefined,
    filtro.stato && filtro.stato !== "tutti" ? eq(certificate.status, STATO_DB[filtro.stato]) : undefined,
  ].filter(Boolean);
  return withTenant({ platformAdmin: true }, async (tx) =>
    tx
      .select({
        id: certificate.id,
        status: certificate.status,
        number: certificate.number,
        accreditatoNumero: certificate.accreditatoNumero,
        learnerName: sql<string>`coalesce(${certificate.learnerName}, ${user.name})`,
        learnerEmail: user.email,
        courseTitle: course.title,
        soloEvalis: course.attestatoSoloEvalis,
        createdAt: certificate.createdAt,
        issuedAt: certificate.issuedAt,
        codiceFiscale: sql<string | null>`coalesce(${certificate.codiceFiscale}, ${anagraficaCertificato.codiceFiscale})`,
        dataNascita: sql<string | null>`coalesce(${certificate.dataNascita}, ${anagraficaCertificato.dataNascita})::text`,
        luogoNascita: sql<string | null>`coalesce(${certificate.luogoNascita}, ${anagraficaCertificato.luogoNascita})`,
      })
      .from(certificate)
      .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
      .innerJoin(user, eq(user.id, enrollment.userId))
      .innerJoin(course, eq(course.id, enrollment.courseId))
      .leftJoin(anagraficaCertificato, eq(anagraficaCertificato.userId, enrollment.userId))
      .where(condizioni.length ? and(...condizioni) : undefined)
      .orderBy(desc(certificate.createdAt))
      .limit(200),
  );
}

const percorsoAccreditato = (verifyUuid: string) => `accreditati/${verifyUuid}-${Date.now()}.pdf`;
const percorsoValido = (verifyUuid: string, path: string) =>
  new RegExp(`^accreditati/${verifyUuid}-\\d{13}\\.pdf$`).test(path);

/** Primo passo del caricamento: il server decide il percorso e firma il link (testabile, senza guard). */
export async function preparaCaricamentoById(certificateId: string, ctx: TenantCtx = { platformAdmin: true }) {
  const d = await datiCertificato(certificateId, ctx);
  if (!d) throw new Error("Certificato inesistente.");
  if (d.status === "revoked") throw new Error("Certificato revocato: non si può caricare.");
  const path = percorsoAccreditato(d.verifyUuid);
  return { path, url: await linkCaricamentoCertificato(path) };
}

/**
 * Il numero dell'attestato accreditato come si salva e si cerca: senza spazi, in maiuscolo.
 * Lettere, cifre e i separatori usati nei numeri di certificato; da 3 a 40 caratteri.
 */
export function normalizzaNumeroAccreditato(raw: string): string | null {
  const n = raw.replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9][A-Z0-9/._-]{2,39}$/.test(n) ? n : null;
}

/**
 * Secondo passo: il file è su Storage. Si controlla TUTTO prima di emettere — percorso del
 * certificato giusto, file presente, PDF vero, dimensione — poi stato `issued`, audit e mail.
 * Su un certificato già accreditato serve `sostituisci` (file sbagliato da correggere).
 * `numeroAccreditato`: il numero stampato sull'attestato dell'ente; la verifica pubblica lo
 * riconosce. Deve essere unico. In una sostituzione, se manca, resta quello di prima.
 */
export async function confermaCaricamentoById(
  certificateId: string,
  path: string,
  reviewerUserId: string,
  opts: { sostituisci?: boolean; numeroAccreditato?: string } = {},
  ctx: TenantCtx = { platformAdmin: true },
) {
  const d = await datiCertificato(certificateId, ctx);
  if (!d) throw new Error("Certificato inesistente.");
  if (d.status === "revoked") throw new Error("Certificato revocato: non si può caricare.");
  if (d.status === "issued" && !opts.sostituisci) throw new Error("Il certificato è già accreditato: conferma la sostituzione.");
  if (!percorsoValido(d.verifyUuid, path)) throw new Error("File non riconosciuto per questo certificato.");

  // numero dell'attestato: valido e non già usato (né come numero accreditato né come numero
  // EVALIS) da un ALTRO certificato. Se non va, il file appena caricato si butta.
  let accreditatoNumero = d.accreditatoNumero;
  if (opts.numeroAccreditato !== undefined && opts.numeroAccreditato.trim() !== "") {
    const n = normalizzaNumeroAccreditato(opts.numeroAccreditato);
    const occupato =
      n &&
      (
        await withTenant(ctx, (tx) =>
          tx
            .select({ id: certificate.id })
            .from(certificate)
            .where(and(ne(certificate.id, certificateId), or(eq(certificate.accreditatoNumero, n), eq(certificate.number, n))))
            .limit(1),
        )
      ).length > 0;
    if (!n || occupato) {
      await deleteCertificatePdf(path).catch(() => {});
      throw new ErroreUtente(
        n
          ? `Il numero ${n} è già usato per un altro certificato: controlla il numero stampato sull'attestato.`
          : "Numero dell'attestato non valido: scrivilo come compare sul PDF (lettere, cifre, trattini o barre; da 3 a 40 caratteri).",
      );
    }
    accreditatoNumero = n;
  }
  // il numero che l'utente vede dall'accreditamento in poi: quello dell'attestato, se c'è
  const numeroMostrato = accreditatoNumero ?? d.number;

  const bytes = await leggiCertificatoPdf(path);
  if (!bytes) throw new Error("Il file non risulta caricato: riprova.");
  const pdfVero = Buffer.from(bytes.slice(0, 5)).toString("latin1") === "%PDF-";
  if (!pdfVero || bytes.length > MAX_ACCREDITATO_BYTES) {
    await deleteCertificatePdf(path).catch(() => {});
    throw new Error(pdfVero ? "Il file supera 20 MB." : "Il file non è un PDF.");
  }

  const sostituzione = d.status === "issued";
  const now = new Date();
  await withTenant(ctx, async (tx) => {
    await tx
      .update(certificate)
      .set({
        status: "issued",
        number: d.number,
        accreditatoNumero,
        pdfPath: path,
        approvedBy: reviewerUserId,
        approvedAt: now,
        ...(sostituzione ? {} : { issuedAt: now }),
        updatedAt: now,
      })
      .where(eq(certificate.id, certificateId));
    const { organizationId, userId } = await auditContextFromEnrollment(tx, d.enrollmentId);
    await appendActivity(tx, {
      organizationId,
      userId,
      verb: sostituzione ? "certificate-replaced" : "certificate-issued",
      object: `certificate:${certificateId}`,
      payload: { number: d.number, ...(accreditatoNumero ? { accreditato: accreditatoNumero } : {}), file: path },
    });
  });

  // mail best-effort: il certificato è già emesso e scaricabile dall'area privata
  // alla prima emissione, se l'opinione sul corso manca, la mail la chiede (un guasto qui non la chiede)
  const chiedi = !sostituzione && !(await haRecensione(d.enrollmentId).catch(() => true));
  const mail = mailAccreditatoUtente({ ...d, number: numeroMostrato }, baseUrl(), sostituzione, chiedi);
  await inviaEmailConAllegati({
    to: d.learnerEmail,
    ...mail,
    allegati: [{ nome: nomeFileCertificato(numeroMostrato, false), contenuto: bytes }],
  }).catch((e) => console.error(`[certificati] mail accreditato non inviata (${numeroMostrato})`, e));

  return { id: certificateId, status: "issued" as const, number: numeroMostrato, sostituito: sostituzione };
}

/** Server Action: link di caricamento (solo staff piattaforma). */
export async function preparaCaricamento(certificateId: string) {
  await requirePlatformAdmin();
  return preparaCaricamentoById(certificateId);
}

/** Server Action: conferma del caricamento ed emissione (solo staff piattaforma). */
export async function confermaCaricamento(certificateId: string, path: string, sostituisci: boolean, numeroAccreditato?: string) {
  const ctx = await requirePlatformAdmin();
  return confermaCaricamentoById(certificateId, path, ctx.user.id, { sostituisci, numeroAccreditato });
}

/**
 * Corsi con attestato SOLO EVALIS: dopo la verifica dello staff la piattaforma genera l'attestato
 * definitivo (stesso numero e stesso QR del provvisorio), lo salva, lo emette e lo manda via mail.
 * Solo da `ready_for_review`: un attestato già emesso o revocato non si riemette, e su un corso
 * con certificato accreditato si rifiuta (lì il PDF lo carica lo staff). Testabile, senza guard.
 */
export async function emettiAttestatoEvalisById(
  certificateId: string,
  reviewerUserId: string,
  ctx: TenantCtx = { platformAdmin: true },
) {
  const d = await datiCertificato(certificateId, ctx);
  if (!d) throw new Error("Certificato inesistente.");
  if (!d.soloEvalis) throw new ErroreUtente("Questo corso rilascia il certificato accreditato: va caricato il PDF dell'ente.");
  if (d.status === "revoked") throw new ErroreUtente("Certificato revocato: non si può emettere.");
  if (d.status !== "ready_for_review") throw new ErroreUtente(`L'attestato ${d.number} è già stato emesso.`);

  const now = new Date();
  const pdf = await pdfDefinitivoEvalis(d, now);
  const path = await uploadCertificatePdf(d.verifyUuid, pdf);

  const emesso = await withTenant(ctx, async (tx) => {
    // solo se è ancora in attesa: due clic contemporanei non emettono due volte
    const righe = await tx
      .update(certificate)
      .set({ status: "issued", number: d.number, pdfPath: path, approvedBy: reviewerUserId, approvedAt: now, issuedAt: now, updatedAt: now })
      .where(and(eq(certificate.id, certificateId), eq(certificate.status, "ready_for_review")))
      .returning({ id: certificate.id });
    if (righe.length === 0) return false;
    const { organizationId, userId } = await auditContextFromEnrollment(tx, d.enrollmentId);
    await appendActivity(tx, {
      organizationId,
      userId,
      verb: "certificate-issued",
      object: `certificate:${certificateId}`,
      payload: { number: d.number, tipo: "attestato-evalis", file: path },
    });
    return true;
  });
  if (!emesso) throw new ErroreUtente(`L'attestato ${d.number} è già stato emesso.`);

  // mail best-effort: l'attestato è già emesso e scaricabile dall'area privata
  const chiedi = !(await haRecensione(d.enrollmentId).catch(() => true)); // opinione mancante → la mail la chiede
  const mail = mailAttestatoEvalisUtente(d, baseUrl(), chiedi);
  await inviaEmailConAllegati({
    to: d.learnerEmail,
    ...mail,
    allegati: [{ nome: nomeFileCertificato(d.number, false), contenuto: pdf }],
  }).catch((e) => console.error(`[certificati] mail attestato EVALIS non inviata (${d.number})`, e));

  return { id: certificateId, status: "issued" as const, number: d.number };
}

/**
 * Il PDF definitivo di un attestato EVALIS. Dal 06/11/2026 porta il TIMBRO EVALIS Academy al posto
 * della firma. Solo con `conFirma` (la riconsegna degli attestati emessi prima, `rifirma…`) porta la
 * firma, che sta nello storage PRIVATO (il repository è pubblico): senza, quel PDF non si produce.
 */
async function pdfDefinitivoEvalis(d: DatiCompleti, emessoIl: Date, conFirma = false): Promise<Uint8Array> {
  const firma = conFirma ? await leggiCertificatoPdf(PERCORSO_FIRMA_EVALIS) : undefined;
  if (conFirma && !firma) throw new ErroreUtente("Firma EVALIS non disponibile: l'attestato non è stato emesso. Riprova o avvisa l'amministratore.");
  const nascita = d.luogoNascita && d.dataNascita ? { nascita: `nato/a a ${d.luogoNascita} il ${dataNascitaLeggibile(d.dataNascita)}` } : {};
  // tutti gli attestati EVALIS definitivi hanno lo stile EVALIS Academy col protocollo (19/10/2026)
  return buildAttestatoEvalisPdf({
    learnerName: d.learnerName,
    courseTitle: d.courseTitle,
    durataMinuti: d.requiredMinutes,
    issuedAt: emessoIl,
    number: d.number,
    verifyUrl: d.verifyUrl,
    firma: firma ?? undefined,
    ...nascita,
  });
}

/**
 * Riconsegna FIRMATA di un attestato EVALIS già emesso prima che la firma esistesse (richiesta
 * dell'utente del 17/10/2026). Stesso numero, stessa data di emissione, stesso QR: cambia solo
 * il PDF, che ora porta la firma. Il file consegnato prima NON si cancella (resta nello storage
 * come prova); il certificato punta al nuovo, nel registro resta `certificate-resigned` con
 * operatore e motivo, e il titolare riceve il PDF firmato. Testabile, senza guard.
 */
export async function rifirmaAttestatoEvalisById(
  certificateId: string,
  operatore: string,
  motivo: string,
  ctx: TenantCtx = { platformAdmin: true },
) {
  if (!operatore.trim() || !motivo.trim()) throw new ErroreUtente("Servono operatore e motivo.");
  const d = await datiCertificato(certificateId, ctx);
  if (!d) throw new Error("Certificato inesistente.");
  if (!d.soloEvalis) throw new ErroreUtente("Solo gli attestati EVALIS si rifirmano: l'accreditato è il PDF dell'ente.");
  if (d.status !== "issued" || !d.pdfPath) throw new ErroreUtente(`L'attestato ${d.number} non è emesso: si emette dalla console, già firmato.`);
  const [{ emessoIl }] = await withTenant(ctx, (tx) =>
    tx.select({ emessoIl: certificate.issuedAt }).from(certificate).where(eq(certificate.id, certificateId)),
  );
  if (!emessoIl) throw new Error(`Attestato ${d.number} senza data di emissione.`);

  const pdf = await pdfDefinitivoEvalis(d, emessoIl, true);
  const path = `${d.verifyUuid}-firmato-${Date.now()}.pdf`;
  await caricaPdfCertificatoA(path, pdf);

  const aggiornato = await withTenant(ctx, async (tx) => {
    const righe = await tx
      .update(certificate)
      .set({ pdfPath: path, updatedAt: new Date() })
      .where(and(eq(certificate.id, certificateId), eq(certificate.status, "issued"), eq(certificate.pdfPath, d.pdfPath!)))
      .returning({ id: certificate.id });
    if (righe.length === 0) return false;
    const { organizationId, userId } = await auditContextFromEnrollment(tx, d.enrollmentId);
    await appendActivity(tx, {
      organizationId,
      userId,
      verb: "certificate-resigned",
      object: `certificate:${certificateId}`,
      payload: { number: d.number, file: path, precedente: d.pdfPath, operatore, motivo },
    });
    return true;
  });
  if (!aggiornato) throw new ErroreUtente(`L'attestato ${d.number} è cambiato nel frattempo: riprova.`);

  const mail = mailAttestatoEvalisFirmato(d, baseUrl());
  await inviaEmailConAllegati({
    to: d.learnerEmail,
    ...mail,
    allegati: [{ nome: nomeFileCertificato(d.number, false), contenuto: pdf }],
  }).catch((e) => console.error(`[certificati] mail attestato firmato non inviata (${d.number})`, e));

  return { id: certificateId, number: d.number, file: path, precedente: d.pdfPath };
}

/** Server Action: emissione dell'attestato EVALIS (solo staff piattaforma). */
export async function emettiAttestatoEvalis(certificateId: string) {
  const ctx = await requirePlatformAdmin();
  return emettiAttestatoEvalisById(certificateId, ctx.user.id);
}

/** Logica di revoca (testabile, senza guard). */
export async function revokeCertificateById(
  certificateId: string,
  _reviewerUserId: string,
  reason: string,
  ctx: TenantCtx = {},
) {
  const now = new Date();
  return withTenant(ctx, async (tx) => {
    const [cert] = await tx
      .select({ id: certificate.id, enrollmentId: certificate.enrollmentId })
      .from(certificate)
      .where(eq(certificate.id, certificateId))
      .limit(1);
    if (!cert) throw new Error("Certificato inesistente.");

    await tx
      .update(certificate)
      .set({ status: "revoked", revokedAt: now, updatedAt: now })
      .where(eq(certificate.id, certificateId));
    const { organizationId, userId } = await auditContextFromEnrollment(tx, cert.enrollmentId);
    await appendActivity(tx, {
      organizationId,
      userId,
      verb: "certificate-revoked",
      object: `certificate:${certificateId}`,
      payload: { reason },
    });
    return { id: certificateId, status: "revoked" as const };
  });
}

/** Server Action: revoca (solo staff piattaforma). */
export async function revokeCertificate(certificateId: string, reason: string) {
  const ctx = await requirePlatformAdmin();
  return revokeCertificateById(certificateId, ctx.user.id, reason, { platformAdmin: true });
}

/**
 * Verifica pubblica per CHIAVE: il codice del QR (uuid) oppure il numero stampato
 * (EVALIS-2026-XXXXXXXX, maiuscole o minuscole). Funzione SECURITY DEFINER (migrazione 0030):
 * legge UN solo certificato con i dati minimi d'attestazione. Qualunque input sporco → null.
 */
export async function getCertificatoPerChiave(chiave: string) {
  const k = chiave.trim().slice(0, 64);
  if (!k) return null;
  const rows = (await db.execute(
    sql`SELECT status, number, created_at, issued_at, learner_name, course_title FROM verifica_certificato(${k})`,
  )) as unknown as {
    status: string;
    number: string | null;
    created_at: Date;
    issued_at: Date | null;
    learner_name: string;
    course_title: string;
  }[];
  const row = rows[0];
  if (!row) return null;
  return {
    valid: row.status === "issued",
    provvisorio: row.status === "ready_for_review",
    status: row.status,
    number: row.number,
    completedAt: row.created_at,
    issuedAt: row.issued_at,
    learnerName: row.learner_name,
    courseTitle: row.course_title,
  };
}

/** Download protetto del PDF ACCREDITATO: solo il proprietario dell'enrollment o lo staff. */
export async function getCertificateDownloadUrl(certificateId: string): Promise<string> {
  const ctx = await requireSession();
  // staff vede tutti (valvola), altrimenti scope al proprio userId: in entrambi i casi
  // la lettura è gated dalla RLS, e il controllo ownership/staff sotto resta la barriera.
  // L-1 (audit go-live): stessa nozione di staff di approve/revoke (platformRole OR allowlist),
  // così un admin via platformRole non-allowlist può scaricare quello che può approvare.
  const staff = isPlatformAdmin(ctx.user as { email: string; platformRole?: string | null });
  const tenantCtx: TenantCtx = staff ? { platformAdmin: true } : { userId: ctx.user.id };
  const [cert] = await withTenant(tenantCtx, async (tx) =>
    tx
      .select({ pdfPath: certificate.pdfPath, ownerId: enrollment.userId })
      .from(certificate)
      .innerJoin(enrollment, eq(enrollment.id, certificate.enrollmentId))
      .where(eq(certificate.id, certificateId))
      .limit(1),
  );
  if (!cert || !cert.pdfPath) throw new Error("Certificato non disponibile.");
  const isOwner = cert.ownerId === ctx.user.id;
  if (!isOwner && !staff) throw new Error("Permesso negato.");
  return signedCertificateUrl(cert.pdfPath);
}

/**
 * Il PDF del certificato per la rotta /api/certificato/[id]: il PROVVISORIO generato al volo
 * finché l'accreditato non c'è, poi il link all'accreditato. Stessa barriera del download:
 * proprietario o staff. `null` sia per un id inesistente sia per uno altrui.
 */
export async function certificatoPerDownload(
  certificateId: string,
  chi: { userId: string; staff: boolean },
): Promise<{ tipo: "provvisorio"; nome: string; pdf: Uint8Array } | { tipo: "accreditato"; url: string } | null> {
  const d = await datiCertificato(certificateId, chi.staff ? { platformAdmin: true } : { userId: chi.userId });
  if (!d || (!chi.staff && d.ownerId !== chi.userId)) return null;
  if (d.status === "issued" && d.pdfPath) return { tipo: "accreditato", url: await signedCertificateUrl(d.pdfPath) };
  if (d.status === "ready_for_review") return { tipo: "provvisorio", nome: nomeFileCertificato(d.number, true), pdf: await pdfProvvisorio(d) };
  return null;
}
