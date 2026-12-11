import "server-only";
import { createHash } from "crypto";
import { FieldValue, type Firestore, type DocumentReference } from "firebase-admin/firestore";
import { applyHumanValidationAction } from "@/utils/humanValidationPolicy";
import { evidenceAliases, evidenceReviewLocatorId, institutionalReviewState, reviewVersion, photoReviewContext, type EvidenceReviewRequest } from "@/utils/institutionalEvidenceReview";
import {isPandillasEvidence} from '@/utils/perfiladorEvidenceScope';
import { GeointEventOutboxService } from "./geoint/geointEventOutboxService";
import { normalizeStreetViewFindingForPersistence, recoverHistoricalStreetViewFindingForApproval } from "./streetViewFindingService";
import { makeFirestoreSafe } from "@/utils/firestoreSafe";
import { isCertifiedR4FinalReview } from '@/utils/certifiedR4PhotoReview';
import {buildEvidenceReviewSeal} from './institutionalEvidenceReviewSeal';
import {compactFindingRef} from '@/utils/projectRootReconciliation';
import {buildPerfiladorContextObservation,contextObservationId,assertPerfiladorContextObservation,PERFILADOR_CONTEXT_OBSERVATION_SCHEMA} from './perfiladorContextObservation';

// Invoked only after the existing institutional entity boundary authorizes WRITE.
export async function commitInstitutionalEvidenceReview(db: Firestore, actor: any, input: EvidenceReviewRequest) {
  return db.runTransaction(async tx => {
    const parentRef = db.doc(`projects/${input.projectId}`);
    const parent = (await tx.get(parentRef)).data();
    if (!parent || parent.deleted || parent.estado === "ARCHIVADO" || parent.status === "ARCHIVADO") throw new Error("EVIDENCE_REVIEW_PROJECT_INACCESSIBLE");
    if(input.includeContextInReport&&(parent.lifecycleDeletionPending||['CERRADO','EN REVISIÓN'].includes(parent.estado)||parent.approvedFindingRefs!==undefined&&!Array.isArray(parent.approvedFindingRefs)))throw Error('EVIDENCE_REVIEW_PROJECT_INACCESSIBLE');
    const tactical = Array.isArray(parent.tacticalStreetViews) ? parent.tacticalStreetViews : [];
    const childRef = input.source === "TACTICAL_STREET_VIEW" ? null : db.doc(`projects/${input.projectId}/${input.source === "PHOTO" ? "photos" : input.source === "DOCUMENT_PHOTO" ? "documents" : "streetview_findings"}/${input.id}`);
    const child = childRef ? await tx.get(childRef) : null;
    const rootRef = input.source === "STREETVIEW_FINDING" ? db.doc(`streetview_findings/${input.id}`) : null;
    const root = rootRef ? await tx.get(rootRef) : null;
    if (root?.exists && root.data()?.expedienteId !== input.projectId) throw new Error("EVIDENCE_REVIEW_CROSS_PROJECT");
    const matches = tactical.filter((item: any) => evidenceReviewLocatorId(item) === input.id);
    if (input.source === "TACTICAL_STREET_VIEW" && matches.length !== 1) throw new Error("EVIDENCE_REVIEW_TARGET_AMBIGUOUS_OR_MISSING");
    const prior = input.source === "TACTICAL_STREET_VIEW" ? matches[0] : child?.data() || root?.data();
    if (!prior || prior.deleted) throw new Error("EVIDENCE_REVIEW_NOT_FOUND");
    if (isCertifiedR4FinalReview(prior)) throw new Error('CERTIFIED_R4_REVIEW_FINAL');
    for (const record of [prior, root?.data()].filter(Boolean)) {
      if (record.expedienteId && record.expedienteId !== input.projectId || record.projectId && record.projectId !== input.projectId) throw new Error("EVIDENCE_REVIEW_CROSS_PROJECT");
    }
    if (input.source === "DOCUMENT_PHOTO" && !/^image\//i.test(prior.type || prior.mimeType || prior.multimodalEvidence?.mimeType || "")) throw new Error("EVIDENCE_REVIEW_NOT_PHOTOGRAPHIC");
    // A repeated confirmation reuses the real sealed admission. It does not
    // create another review or change the person/time of the original decision.
    if(input.includeContextInReport&&input.action==='APPROVE'&&input.contextualization?.text.trim()===photoReviewContext(prior)&&prior.humanValidationStatus==='APPROVED'&&/^context-[a-f0-9]{64}$/.test(prior.reportContextObservationRef??'')){
      try{const id=prior.reportContextObservationRef,reference=(parent.approvedFindingRefs??[]).find((r:any)=>r.findingId===id),[record,observationSeal,evidenceSeal]=await Promise.all([tx.get(db.doc('projects/'+input.projectId+'/contextObservations/'+id)),tx.get(db.doc('projects/'+input.projectId+'/contextObservationSeals/'+id)),tx.get(db.doc('projects/'+input.projectId+'/institutionalEvidenceReviewSeals/'+prior.institutionalReviewSealId))]);
       assertPerfiladorContextObservation({projectId:input.projectId,project:parent,reference,record:record.data(),seal:observationSeal.data(),evidence:prior,evidenceSeal:evidenceSeal.data()});
       return {...prior,reviewTarget:{source:input.source,id:input.id}};
      }catch{if(reviewVersion(prior)!==input.expectedReview)throw Error('EVIDENCE_REVIEW_STALE_RELOAD_REQUIRED');}
    }
    if (reviewVersion(prior) !== input.expectedReview) throw new Error("EVIDENCE_REVIEW_STALE_RELOAD_REQUIRED");
    const context=input.contextualization;
    if(context){
      if(isPandillasEvidence(prior))throw Error('EVIDENCE_REVIEW_CONTEXT_SCOPE_INVALID');
      const stored=photoReviewContext(prior);
      if(stored!==context.expectedSavedContext.trim()&&stored!==context.text.trim())throw Error('EVIDENCE_REVIEW_CONTEXT_CHANGED');
    }
    const now = new Date().toISOString();
    const identity = { id: actor.institutionalUserId, uid: `user:${actor.institutionalUserId}`, name: actor.username, role: actor.role };
    const patch = { ...applyHumanValidationAction({ action: input.action, validatorIdentity: identity, validatedAt: now }),
      validationDate: now, validationComment: input.comment.trim() };
    const isStreetView = (input.source === "TACTICAL_STREET_VIEW" || input.source === "STREETVIEW_FINDING") || prior.isStreetView || prior.streetViewMetadata || prior.sourceProvider === "GOOGLE_STREET_VIEW" || /STREET_?VIEW/i.test(prior.tipo || prior.evidenceType || "");
    const reviewPatch = isStreetView ? { ...patch, estado: institutionalReviewState(input.action), estado_revision: institutionalReviewState(input.action), status: institutionalReviewState(input.action) } : patch;
    let result = { ...prior, ...reviewPatch, ...(input.source==='TACTICAL_STREET_VIEW'&&!prior.id?{}:{id:prior.id||input.id}) };
    if(context)result={...result,evidenceId:prior.evidenceId||prior.multimodalEvidence?.evidenceId||input.id,comentario:context.text.trim(),contextoUsuario:context.text.trim(),...(input.source==='DOCUMENT_PHOTO'?{context:context.text.trim()}:{}),...(prior.requiresContext===true&&context.text.trim().length>=10?{requiresContext:false}:{}),isContextualized:context.text.trim().length>=10,contextualizedAt:Date.parse(now),contextualizedBy:actor.username};
    if (input.source === "STREETVIEW_FINDING") {
      if(prior.requiresContext===true&&input.action==='APPROVE'){
        if(input.comment.trim().length<10)throw Error('EVIDENCE_REVIEW_CONTEXT_REQUIRED');
        result={...result,requiresContext:false,contextoUsuario:input.comment.trim(),contextualizedAt:now,descripcion:input.comment.trim(),observaciones_visual:input.comment.trim()};
      }
      const candidate = { ...result, expedienteId: input.projectId, usuarioRevision: actor.username };
      // Validate existing traceability; do not synthesize or create another finding.
      const normalized = normalizeStreetViewFindingForPersistence(input.action === "APPROVE" ? recoverHistoricalStreetViewFindingForApproval(candidate) : candidate);
      result = { ...candidate, ...normalized };
    }
    if (input.source === "DOCUMENT_PHOTO" && prior.multimodalEvidence) result = { ...result, multimodalEvidence: { ...prior.multimodalEvidence, ...patch } };
    result = makeFirestoreSafe(result);
    const aliases = new Set(evidenceAliases({ ...prior, id: prior.id || input.id }));
    let updatedTactical = tactical.map((item: any) => isStreetView && evidenceAliases(item).some(alias => aliases.has(alias)) ? { ...item, ...reviewPatch } : item);
    const eventType = input.action === "APPROVE" ? "HUMAN_APPROVED" : input.action === "REJECT" ? "HUMAN_REJECTED" : "HUMAN_RETURNED_FOR_REANALYSIS";
    const digest = createHash("sha256").update(JSON.stringify([input.source, input.id, patch, input.expectedReview])).digest("hex");
    result = { ...result, institutionalReviewSealId: digest };
    if(input.includeContextInReport)result={...result,reportContextObservationRef:contextObservationId(input.projectId,input.source,input.id,digest)};
    if(input.source==='TACTICAL_STREET_VIEW')updatedTactical=updatedTactical.map((item:any)=>evidenceReviewLocatorId(item)===input.id?result:item);
    const sealRef = db.doc(`projects/${input.projectId}/institutionalEvidenceReviewSeals/${digest}`);
    const seal = buildEvidenceReviewSeal({sealId:digest,projectId:input.projectId,source:input.source,entityId:input.id,
      action:input.action,actorId:actor.institutionalUserId,reviewedAt:now},result);
    if((await tx.get(sealRef)).exists)throw new Error('EVIDENCE_REVIEW_CONFLICT');
    const observation=input.includeContextInReport?buildPerfiladorContextObservation({projectId:input.projectId,source:input.source as 'PHOTO'|'DOCUMENT_PHOTO',id:input.id,evidence:result,project:parent,actor,reviewedAt:now}):null;
    const observationRef=observation?db.doc('projects/'+input.projectId+'/contextObservations/'+observation.record.findingId):null,observationSealRef=observation?db.doc('projects/'+input.projectId+'/contextObservationSeals/'+observation.record.findingId):null;
    if(observationRef&&observationSealRef){const [existing,existingSeal]=await Promise.all([tx.get(observationRef),tx.get(observationSealRef)]);if(existing.exists||existingSeal.exists)throw Error('EVIDENCE_REVIEW_CONFLICT');}
    const writes: Array<() => void> = [];
    const adapter = { get: async (ref: any) => { const snapshot = await tx.get(ref as DocumentReference); return { exists: () => snapshot.exists, data: () => snapshot.data() }; },
      set: (ref: any, data: any, options?: any) => writes.push(() => options ? tx.set(ref, data, options) : tx.set(ref, data)) };
    const prepared = await GeointEventOutboxService.prepareEventInTransaction(adapter, db, {
      eventType, expedienteId: input.projectId, traceabilityId: `evidence-review:${input.source}:${input.id}:${digest}`,
      actor: identity.uid, source: "INSTITUTIONAL_SERVER_ENTITY", status: patch.humanValidationStatus,
      entityType: input.source, entityId: input.id, metadata: { decision: input.action, comment: patch.validationComment },
    }, (database, ...segments) => database.doc(segments.join("/")));
    const auditRef = db.doc(`audit_logs/evidence-review-${digest}`);
    const audit = await tx.get(auditRef);
    if (audit.exists || prepared.exists) throw new Error("EVIDENCE_REVIEW_CONFLICT");
    GeointEventOutboxService.commitPreparedEventInTransaction(adapter, prepared, () => FieldValue.serverTimestamp());
    if (childRef) tx.set(childRef, result);
    if (rootRef) tx.set(rootRef, result);
    const parentPatch: any = { institutionalSourceRevision: Number.isSafeInteger(parent.institutionalSourceRevision) ? parent.institutionalSourceRevision + 1 : 1 };
    if(input.source==='STREETVIEW_FINDING'){
      const refs=(Array.isArray(parent.approvedFindingRefs)?parent.approvedFindingRefs:[]).filter((ref:any)=>(ref?.findingId||ref?.id)!==input.id);
      const approved=input.action==='APPROVE'?compactFindingRef(result):null;
      parentPatch.approvedFindingRefs=makeFirestoreSafe(approved?[...refs,approved]:refs);
    }
    if(observation&&observationRef&&observationSealRef){
      const old=(Array.isArray(parent.approvedFindingRefs)?parent.approvedFindingRefs:[]).filter((r:any)=>!(r?.schemaVersion===PERFILADOR_CONTEXT_OBSERVATION_SCHEMA&&r.sourceLocator?.source===input.source&&r.sourceLocator?.id===input.id));
      parentPatch.approvedFindingRefs=makeFirestoreSafe([...old,observation.ref]);
      tx.create(observationRef,observation.record);tx.create(observationSealRef,observation.seal);
    }
    if (input.source === "TACTICAL_STREET_VIEW" || updatedTactical.some((item: any, index: number) => item !== tactical[index])) parentPatch.tacticalStreetViews = makeFirestoreSafe(updatedTactical);
    tx.update(parentRef, parentPatch);
    for (const write of writes) write();
    tx.create(auditRef, { projectId: input.projectId, entityId: input.id, evidenceSource: input.source,
      action: eventType, decision: input.action, actorInstitutionalUserId: actor.institutionalUserId,
      user: actor.username, timestamp: now, comment: patch.validationComment, source: "SERVER", eventId: prepared.eventId,
      ...(context?{contextSavedWithReview:true,contextSha256:createHash('sha256').update(context.text.trim()).digest('hex')}:{} ),
      ...(observation?{contextIncorporatedForReport:true,contextObservationId:observation.record.findingId,contextObservationHash:observation.seal.recordHash}:{} ) });
    tx.create(sealRef,seal);
    return { ...result, reviewTarget: { source: input.source, id: input.id } };
  });
}
