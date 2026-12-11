import 'server-only';
import type { MultisourcePackage } from '@/types/multisourceAnalyticalAssembly';
import type { ExploitationOutput } from '@/types/intelligenceExploitation';
import { assertMultisourcePackage } from '@/utils/multisourceAnalyticalProjection';
import { assertAnalyticalSafe } from '@/utils/cleanAnalyticalBundle';
import { sanitizeInstitutionalWaText } from '@/utils/multisourceAnalyticalSafety';
import { createHash, randomUUID } from 'node:crypto';
import { getInstitutionalAdminBucket, getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { authorizeInstitutionalProjectAccess } from './institutionalProjectAccessService';
import { requireConfirmedIntelligenceTasking } from './institutionalIntelligenceTasking';
import { taskingAnalyticalProjection, taskingCanonical } from '@/utils/intelligenceTasking';
import { wa5Client } from './wa5Client';
import { executeInstitutionalMultisourceCuration } from './institutionalMultisourceCuration';
import { executeInstitutionalIntelligenceExploitation } from './institutionalIntelligenceExploitation';
import { analyticalTechnicalAnnexStore } from './analyticalTechnicalAnnex';
import { createWaInstitutionalBackingStore } from './wa5InstitutionalTechnicalAnnex';
import { createMultisourceRegistryStore, type MultisourcePrivateObjects } from './multisourceTechnicalAnnex';
import { deliverInstitutionalMultisourcePackage, type MultisourceStores } from './institutionalMultisourceDelivery';
import type { WaLocalDecision } from '@/types/wa5InstitutionalCuration';
import type { ExploitationDependencies } from '@/types/intelligenceExploitation';

export type Wa5V1GapCode = 'TASKING_CHANGED' | 'GEOGRAPHY_CHANGED' | 'ACCESS_DENIED' |
  'NOT_CONFIGURED' | 'API_UNAVAILABLE' | 'BACKING_UNAVAILABLE' | 'EVALUATION_PENDING' |
  'NO_ADMITTED_WA_EVIDENCE' | 'ANALYSIS_UNAVAILABLE';

export type Wa5V1Result =
  | { status: 'GAP'; code: Wa5V1GapCode; message: string; analysisRef: null; backingRef: null }
  | { status: 'PENDING_HUMAN_ACCEPTANCE'; code: null; message: string; analysisRef: string;
      backingRef: string; output: ExploitationOutput; waEvidenceCount: number; promptContext: string };

type RunDependencies = {
  checkpoint: () => Promise<void>;
  curate: () => Promise<{ packet: MultisourcePackage }>;
  exploit: (packet: MultisourcePackage) => Promise<{ id: string; output: ExploitationOutput }>;
};

const explanations: Record<Wa5V1GapCode, string> = {
  TASKING_CHANGED: 'El encargo cambió durante la lectura; no se acredita ausencia de hechos.',
  GEOGRAPHY_CHANGED: 'La geografía rectora cambió; se requiere una nueva curación.',
  ACCESS_DENIED: 'La autorización vigente no permite leer esta fuente.',
  NOT_CONFIGURED: 'La fuente WA5 no está configurada para este encargo.',
  API_UNAVAILABLE: 'La consulta WA5 no pudo completarse; el resultado es indeterminado.',
  BACKING_UNAVAILABLE: 'No quedó verificado el respaldo técnico privado.',
  EVALUATION_PENDING: 'Los reportes WA requieren evaluación local humana antes de su explotación.',
  NO_ADMITTED_WA_EVIDENCE: 'No hay reportes WA admitidos en este corte; no se infiere ausencia de hechos.',
  ANALYSIS_UNAVAILABLE: 'La explotación institucional no concluyó con respaldo verificable.',
};

export function wa5V1Gap(code: Wa5V1GapCode): Wa5V1Result {
  return { status: 'GAP', code, message: explanations[code], analysisRef: null, backingRef: null };
}

function safeOperationalText(value: string, handling: number): string {
  // The institutional sanitizer handles direct identifiers. Generalise fine location/time
  // combinations in the operational projection to avoid indirect identification.
  return sanitizeInstitutionalWaText(value, handling)
    .replace(/\b\d{1,5}\s+(?:calle|avenida|av\.|privada|andador)\b[^.;,\n]*/gi, '[REDACTED_PII]')
    .replace(/\b(?:a las|hacia las)\s+\d{1,2}:\d{2}\b/gi, 'en horario por verificar');
}

export function projectWa5V1PromptContext(packet: MultisourcePackage): string {
  assertMultisourcePackage(packet);
  const evidence = packet.bundle.curated_evidence.filter(e => e.source === 'WA5');
  const unique = new Map<string, typeof evidence[number]>();
  for (const row of evidence) {
    if (row.review_state !== 'REVIEWED' || row.source_class !== 'REPORTE_OPERATIVO_WA_NO_VALIDADO') continue;
    const key = `${row.category.normalize('NFKC').toLowerCase()}|${row.occurred_on ?? ''}|${row.summary.normalize('NFKC').toLowerCase()}`;
    if (!unique.has(key)) unique.set(key, row);
  }
  const lines = [
    'Contexto operativo WA evaluado localmente. Conserva la clase REPORTE_OPERATIVO_WA_NO_VALIDADO; no es un hecho confirmado.',
    'Reenvíos y cadenas compartidas no constituyen corroboración independiente. La confianza ALTO requiere independencia acreditada.',
    ...[...unique.values()].map(row => `Referencia ${row.evidence_ref}: ${safeOperationalText(row.summary, row.handling_code)}. Limitación: revisión de origen y evaluación local no prueban el hecho.`),
    ...packet.intelligence_gaps.filter(g => g.source === 'WA5').map(g => `Brecha ${g.code}: ${safeOperationalText(g.consequence, 4)}`),
  ];
  const result = lines.join('\n');
  assertAnalyticalSafe(result);
  return result;
}

export async function executePerfiladorWa5V1Integration(deps: RunDependencies): Promise<Wa5V1Result> {
  try {
    await deps.checkpoint();
    const { packet } = await deps.curate();
    assertMultisourcePackage(packet);
    await deps.checkpoint();
    const wa = packet.source_ledger.find(s => s.source === 'WA5');
    if (!wa || wa.state === 'NOT_CONFIGURED' || wa.state === 'NOT_REQUESTED') return wa5V1Gap('NOT_CONFIGURED');
    if (wa.state === 'ACCESS_DENIED') return wa5V1Gap('ACCESS_DENIED');
    if (wa.state !== 'ACQUIRED') return wa5V1Gap('API_UNAVAILABLE');
    const admitted = packet.bundle.curated_evidence.filter(e => e.source === 'WA5');
    if (!admitted.length) return wa5V1Gap(packet.intelligence_gaps.some(g => g.source === 'WA5' && g.code === 'EVALUATION_PENDING') ? 'EVALUATION_PENDING' : 'NO_ADMITTED_WA_EVIDENCE');
    const promptContext = projectWa5V1PromptContext(packet);
    const result = await deps.exploit(structuredClone(packet));
    await deps.checkpoint();
    if (!result.id?.trim() || result.output.review_status !== 'PENDING' || result.output.nivel_confianza.level === 'ALTO') return wa5V1Gap('ANALYSIS_UNAVAILABLE');
    assertAnalyticalSafe(result.output);
    const narrative = [result.output.dictamen_ejecutivo,
      ...result.output.premisas_e_inferencias.map(x => x.text),
      ...result.output.hipotesis_evaluadas.map(x => x.text),
      ...Object.values(result.output.recomendaciones).flat().map(x => `${x.lugar} ${x.horario} ${x.finalidad}`),
    ].join('\n');
    if (sanitizeInstitutionalWaText(narrative, 4) !== narrative)
      return wa5V1Gap('ANALYSIS_UNAVAILABLE');
    return { status: 'PENDING_HUMAN_ACCEPTANCE', code: null, message: 'Análisis V1 pendiente de aceptación humana.', analysisRef: result.id,
      backingRef: packet.technical_registry_ref, output: result.output, waEvidenceCount: admitted.length, promptContext };
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (/TASKING|STALE/.test(code)) return wa5V1Gap('TASKING_CHANGED');
    if (/GEOGRAPHY/.test(code)) return wa5V1Gap('GEOGRAPHY_CHANGED');
    if (/ACCESS|AUTHORIZATION|REVOKED/.test(code)) return wa5V1Gap('ACCESS_DENIED');
    if (/BACKING|PERSISTENCE|CUSTODY|REGISTRY/.test(code)) return wa5V1Gap('BACKING_UNAVAILABLE');
    if (/NOT_CONFIGURED/.test(code)) return wa5V1Gap('NOT_CONFIGURED');
    if (/EXPLOITATION/.test(code)) return wa5V1Gap('ANALYSIS_UNAVAILABLE');
    return wa5V1Gap('API_UNAVAILABLE');
  }
}

/** Private create-only storage. No public URL or signed download is generated. */
function privateObjects(): MultisourcePrivateObjects {
  const bucket = getInstitutionalAdminBucket();
  return {
    async createOnly(key, bytes, metadata) {
      await bucket.file(key).save(Buffer.from(bytes), { resumable: false,
        preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType: 'application/json', cacheControl: 'private, no-store', metadata: {
          project: metadata.project, custodians: JSON.stringify(metadata.custodians), sha256: metadata.sha256,
        } },
      });
    },
    async headPrivate(key) {
      const [value] = await bucket.file(key).getMetadata();
      if (value.contentType !== 'application/json' || value.cacheControl !== 'private, no-store') throw Error('WA5_PRIVATE_METADATA_INVALID');
      return { project: String(value.metadata?.project ?? ''), custodians: JSON.parse(String(value.metadata?.custodians ?? 'null')),
        sha256: String(value.metadata?.sha256 ?? '') };
    },
    async readPrivate(key) {
      const metadata = await this.headPrivate(key);
      const [bytes] = await bucket.file(key).download();
      if (bytes.length > 18 * 1024 * 1024) throw Error('WA5_PRIVATE_CAPACITY');
      return { metadata, bytes };
    },
  };
}

/** Other readers are deliberately unconfigured in this WA-only entry. Their ledger remains explicit. */
function waOnlyStores(io: MultisourcePrivateObjects): MultisourceStores {
  const unavailable = async (): Promise<never> => { throw Error('SOURCE_NOT_CONFIGURED'); };
  return {
    common: analyticalTechnicalAnnexStore,
    wa5: createWaInstitutionalBackingStore(io),
    registry: createMultisourceRegistryStore(io),
    c5i: { save: unavailable, read: unavailable, custodian: unavailable },
    inegi: { save: unavailable, read: unavailable, custodians: unavailable },
    contextual: { save: unavailable, read: unavailable, custodians: unavailable },
  };
}

/** Production entry, invoked only by an explicit V1 request. All authority comes from the server session. */
export async function runLivePerfiladorWa5V1(projectId: string, session: string | undefined,
  transport: ExploitationDependencies['transport']): Promise<Wa5V1Result> {
  if (!session || !process.env.WA5_ACCOUNT_ID?.trim()) return wa5V1Gap('NOT_CONFIGURED');
  const first = await requireConfirmedIntelligenceTasking(projectId, session);
  const firstAccess = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: session, action: 'GENERATE_REPORT' });
  if (!firstAccess.allowed) return wa5V1Gap('ACCESS_DENIED');
  const checkpoint = async () => {
    const [current, access] = await Promise.all([
      requireConfirmedIntelligenceTasking(projectId, session),
      authorizeInstitutionalProjectAccess({ projectId, sessionToken: session, action: 'GENERATE_REPORT' }),
    ]);
    if (!access.allowed || access.actor.institutionalUserId !== firstAccess.actor.institutionalUserId || access.actor.role !== firstAccess.actor.role) throw Error('WA5_ACCESS_REVOKED');
    if (current.content_sha256 !== first.content_sha256) throw Error('WA5_TASKING_CHANGED');
  };
  const stores = waOnlyStores(privateObjects());
  let packet: MultisourcePackage | null = null;
  return executePerfiladorWa5V1Integration({ checkpoint,
    curate: async () => {
      const result = await executeInstitutionalMultisourceCuration({ projectId, session }, {
        authorize: authorizeInstitutionalProjectAccess,
        tasking: requireConfirmedIntelligenceTasking,
        now: () => new Date(), uuid: randomUUID, stores, relations: async () => [],
        configuration: { wa5: {
          custodian: projectId, accountBindingRef: process.env.WA5_ACCOUNT_ID!, client: wa5Client, clientOptions: {},
          sourceCurrent: async receipt => {
            await checkpoint();
            return receipt.project_id === projectId && receipt.tasking.tasking_id === first.tasking_id;
          },
          decisionFor: async (record, hash, tasking) => {
            // Only a separately persisted human decision can admit an origin-reviewed WA report.
            const root = `projects/${projectId}/wa5_local_evaluations/`;
            const current = (await getInstitutionalAdminDb().doc(`${root}${record.report_id}__${tasking.version}`).get()).data();
            const value = current ?? (await getInstitutionalAdminDb().doc(`${root}${record.report_id}`).get()).data();
            if (!value || value.original_sha256 !== hash || value.binding?.tasking_id !== tasking.tasking_id) return null;
            return value as WaLocalDecision;
          },
        } },
      });
      packet = result.packet;
      return { packet: result.packet };
    },
    exploit: async currentPacket => {
      if (currentPacket !== packet && JSON.stringify(currentPacket) !== JSON.stringify(packet)) throw Error('WA5_SOURCE_CHANGED');
      let savedId = '';
      const recordPath = (id: string) => getInstitutionalAdminDb().doc(`projects/${projectId}/intelligence_exploitation_v1/${id}`);
      const output = await executeInstitutionalIntelligenceExploitation({ projectId, session }, {
        state: async () => {
          await checkpoint();
          return { projectId, actorId: 'user:' + firstAccess.actor.institutionalUserId, authorized: true, current: true, confirmed: true,
            geographyValid: true, geographyId: first.bindings.geography_id, geographyRevision: first.bindings.geography_revision,
            objectiveRevision: first.bindings.objective_sha256, tasking: taskingAnalyticalProjection(first) };
        },
        deliver: async () => {
          await checkpoint();
          return deliverInstitutionalMultisourcePackage({ projectId, session, packet: currentPacket }, {
            authorize: authorizeInstitutionalProjectAccess, tasking: requireConfirmedIntelligenceTasking,
            now: () => new Date(), stores, verifySources: checkpoint,
          });
        },
        transport,
        persist: async record => {
          await checkpoint();
          savedId = randomUUID();
          await recordPath(savedId).create({ ...record, schema: 'EXPLOITATION_OUTPUT_V1_RECORD', id: savedId,
            taskingVersion: first.version, geographyRevision: first.bindings.geography_revision, createdAt: new Date().toISOString(),
            technicalRegistryRef: currentPacket.technical_registry_ref, reviewStatus: 'PENDING',
            outputDigest: createHash('sha256').update(taskingCanonical(record.output)).digest('hex') });
          return savedId;
        },
        readPersisted: async (_project, id) => {
          await checkpoint();
          const stored = (await recordPath(id).get()).data();
          if (!stored) throw Error('EXPLOITATION_NOT_PERSISTED');
          return { projectId: stored.projectId, actorId: stored.actorId, inputFingerprint: stored.inputFingerprint, output: stored.output };
        },
      });
      return { id: savedId, output: output.output };
    },
  });
}

const analysisId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
type AcceptanceInput = { projectId: string; session: string | undefined; analysisRef: string;
  classification: string; audience: string; confirm?: boolean };

/** A reviewer explicitly accepts a persisted V1 analysis; origin review is never enough. */
export async function acceptPerfiladorWa5V1(input: AcceptanceInput) {
  if (input.confirm !== true || !analysisId.test(input.analysisRef) || !input.session) throw Error('WA5_V1_ACCEPTANCE_INVALID');
  const grant = await authorizeInstitutionalProjectAccess({ projectId: input.projectId, sessionToken: input.session, action: 'WRITE' });
  if (!grant.allowed || !['ADMIN', 'SUPER_ADMIN'].includes(grant.actor.role)) throw Error('WA5_V1_REVIEW_DENIED');
  const tasking = await requireConfirmedIntelligenceTasking(input.projectId, input.session);
  if (!input.classification?.trim() || !input.audience?.trim() || input.audience !== tasking.payload.audience_destination.unit) throw Error('WA5_V1_AUDIENCE_INVALID');
  const governance = (grant.project as Record<string, any>).documentGovernance;
  if (governance?.classification !== input.classification) throw Error('WA5_V1_CLASSIFICATION_CHANGED');
  const db = getInstitutionalAdminDb();
  const record = (await db.doc(`projects/${input.projectId}/intelligence_exploitation_v1/${input.analysisRef}`).get()).data();
  if (!record || record.projectId !== input.projectId || record.id !== input.analysisRef || record.reviewStatus !== 'PENDING' ||
    record.output?.review_status !== 'PENDING' || record.output?.nivel_confianza?.level === 'ALTO' ||
    record.taskingVersion !== tasking.version || record.geographyRevision !== tasking.bindings.geography_revision ||
    record.outputDigest !== createHash('sha256').update(taskingCanonical(record.output)).digest('hex')) throw Error('WA5_V1_ANALYSIS_STALE');
  const registryId = String(record.technicalRegistryRef ?? '').replace(/^multisource-registry:/, '');
  if (!analysisId.test(registryId)) throw Error('WA5_V1_BACKING_REQUIRED');
  await createMultisourceRegistryStore(privateObjects()).read(input.projectId, registryId);
  const fresh = await requireConfirmedIntelligenceTasking(input.projectId, input.session);
  const freshGrant = await authorizeInstitutionalProjectAccess({ projectId: input.projectId, sessionToken: input.session, action: 'WRITE' });
  if (!freshGrant.allowed || freshGrant.actor.institutionalUserId !== grant.actor.institutionalUserId ||
    fresh.content_sha256 !== tasking.content_sha256 || (freshGrant.project as Record<string, any>).documentGovernance?.classification !== input.classification)
    throw Error('WA5_V1_ACCEPTANCE_STALE');
  const acceptance = { schema: 'WA5_V1_ACCEPTANCE_V1', projectId: input.projectId, analysisRef: input.analysisRef,
    taskingVersion: tasking.version, geographyRevision: tasking.bindings.geography_revision,
    classification: input.classification, audience: input.audience, acceptedBy: `user:${grant.actor.institutionalUserId}`,
    acceptedAt: new Date().toISOString(), outputDigest: record.outputDigest, technicalRegistryRef: record.technicalRegistryRef,
    status: 'ACCEPTED' };
  const ref = db.doc(`projects/${input.projectId}/intelligence_exploitation_v1_acceptances/${input.analysisRef}`);
  await ref.create(acceptance);
  return { analysisRef: input.analysisRef, status: 'ACCEPTED' as const, acceptedAt: acceptance.acceptedAt };
}

/** Resolve both the human decision and the private registry on every delivery. */
export async function resolveAcceptedPerfiladorWa5V1(input: Omit<AcceptanceInput, 'confirm'>) {
  if (!analysisId.test(input.analysisRef) || !input.session) throw Error('WA5_V1_REFERENCE_INVALID');
  const access = await authorizeInstitutionalProjectAccess({ projectId: input.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
  if (!access.allowed) throw Error('WA5_V1_ACCESS_DENIED');
  const tasking = await requireConfirmedIntelligenceTasking(input.projectId, input.session);
  const db = getInstitutionalAdminDb(), root = `projects/${input.projectId}`;
  const [recordSnapshot, acceptanceSnapshot] = await Promise.all([
    db.doc(`${root}/intelligence_exploitation_v1/${input.analysisRef}`).get(),
    db.doc(`${root}/intelligence_exploitation_v1_acceptances/${input.analysisRef}`).get(),
  ]);
  const record = recordSnapshot.data(), accepted = acceptanceSnapshot.data();
  if (!record || !accepted || accepted.schema !== 'WA5_V1_ACCEPTANCE_V1' || accepted.status !== 'ACCEPTED' ||
    accepted.analysisRef !== input.analysisRef || accepted.projectId !== input.projectId || record.projectId !== input.projectId ||
    accepted.outputDigest !== record.outputDigest || record.outputDigest !== createHash('sha256').update(taskingCanonical(record.output)).digest('hex') ||
    accepted.technicalRegistryRef !== record.technicalRegistryRef || accepted.taskingVersion !== tasking.version ||
    record.taskingVersion !== tasking.version || accepted.geographyRevision !== tasking.bindings.geography_revision ||
    accepted.classification !== input.classification || accepted.audience !== input.audience ||
    input.audience !== tasking.payload.audience_destination.unit ||
    (access.project as Record<string, any>).documentGovernance?.classification !== input.classification)
    throw Error('WA5_V1_ACCEPTANCE_REQUIRED');
  const registryId = String(record.technicalRegistryRef ?? '').replace(/^multisource-registry:/, '');
  if (!analysisId.test(registryId)) throw Error('WA5_V1_BACKING_REQUIRED');
  await createMultisourceRegistryStore(privateObjects()).read(input.projectId, registryId);
  const fresh = await requireConfirmedIntelligenceTasking(input.projectId, input.session);
  const freshGrant = await authorizeInstitutionalProjectAccess({ projectId: input.projectId, sessionToken: input.session, action: 'GENERATE_REPORT' });
  if (!freshGrant.allowed || freshGrant.actor.institutionalUserId !== access.actor.institutionalUserId || fresh.content_sha256 !== tasking.content_sha256)
    throw Error('WA5_V1_ACCESS_CHANGED');
  return { analysisRef: input.analysisRef, acceptanceRef: input.analysisRef, taskingVersion: tasking.version,
    technicalRegistryRef: record.technicalRegistryRef, classification: input.classification, audience: input.audience };
}

/** Private server capability for the doctrinal edition. Never return this object from an API. */
export async function readAcceptedPerfiladorWa5V1Private(input: Omit<AcceptanceInput,'confirm'>) {
  const proof = await resolveAcceptedPerfiladorWa5V1(input);
  const tasking = await requireConfirmedIntelligenceTasking(input.projectId,input.session);
  const root = `projects/${input.projectId}`;
  const [analysisSnap,acceptanceSnap] = await Promise.all([
    getInstitutionalAdminDb().doc(`${root}/intelligence_exploitation_v1/${input.analysisRef}`).get(),
    getInstitutionalAdminDb().doc(`${root}/intelligence_exploitation_v1_acceptances/${input.analysisRef}`).get(),
  ]);
  const analysis=analysisSnap.data(),acceptance=acceptanceSnap.data();
  if(!analysis||!acceptance||analysis.outputDigest!==acceptance.outputDigest||analysis.technicalRegistryRef!==proof.technicalRegistryRef)
    throw Error('WA5_V1_ACCEPTANCE_CHANGED');
  const registryId=String(proof.technicalRegistryRef).slice('multisource-registry:'.length);
  const registry=await createMultisourceRegistryStore(privateObjects()).read(input.projectId,registryId);
  const waRef=registry.source_refs.find(row=>row.kind==='WA5')?.reference;
  if(!waRef?.startsWith('wa5-institutional-annex:'))throw Error('WA5_V1_BACKING_REQUIRED');
  const waBacking=await createWaInstitutionalBackingStore(privateObjects()).read(input.projectId,waRef.slice('wa5-institutional-annex:'.length));
  const fresh=await requireConfirmedIntelligenceTasking(input.projectId,input.session);
  if(fresh.content_sha256!==tasking.content_sha256||waBacking.binding.tasking_sha256!==tasking.content_sha256)
    throw Error('WA5_V1_TASKING_CHANGED');
  return {proof,tasking,analysis,acceptance,registry,waBacking};
}
