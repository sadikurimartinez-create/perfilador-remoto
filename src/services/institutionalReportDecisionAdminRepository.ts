import "server-only";
import {createHash} from 'crypto';
import { getInstitutionalAdminDb } from "@/lib/firebaseAdmin";
import { GeointEventFingerprintService } from "@/services/geoint/geointEventFingerprintService";
import type { GeointOutboxEventPayload } from "@/services/geoint/geointEventOutboxService";
import type { InstitutionalCertificationRepository } from "./institutionalReportCertificationService";
import type { InstitutionalPublicationRepository } from "./institutionalReportPublicationService";
import type { InstitutionalReportCertification, InstitutionalReportPublication } from "@/utils/reportCertificationGate";

class AdminDecisionRepository {
  protected db = getInstitutionalAdminDb();
  constructor(private collection: string, private idField: string) {}
  protected ref(projectId: string, id: string) { return this.db.collection("projects").doc(projectId).collection(this.collection).doc(id); }
  async get(projectId: string, id: string): Promise<any> { const snap = await this.ref(projectId,id).get(); return snap.exists ? snap.data() : null; }
  async list(projectId: string): Promise<any[]> { return (await this.db.collection("projects").doc(projectId).collection(this.collection).get()).docs.map(doc => doc.data()); }
  protected async commit(record: any, superseded: any[], event?: GeointOutboxEventPayload, uniqueRequest=false) {
    if (!event || event.expedienteId !== record.projectId) throw new Error("REPORT_DECISION_AUDIT_REQUIRED");
    const fingerprint = GeointEventFingerprintService.generateEventFingerprint(event);
    const fingerprintRef = this.db.collection("geoint_event_fingerprints").doc(fingerprint);
    return this.db.runTransaction(async transaction => {
      const project = await transaction.get(this.db.collection("projects").doc(record.projectId));
      const data = project.data();
      if (!data || (data.deleted !== undefined && data.deleted !== false) || data.estado === "ARCHIVADO" || data.status === "ARCHIVADO") throw new Error("REPORT_DECISION_PROJECT_INACCESSIBLE");
      let requestLock:ReturnType<typeof this.ref>|undefined;
      if(uniqueRequest){
        if(record.status!=='PENDING_CERTIFICATION'||!record.documentArtifactReference||!record.documentArtifactHash||event.eventType!=='REPORT_CERTIFICATION_REQUESTED')throw Error('REPORT_CERTIFICATION_REQUEST_INVALID');
        // Same artifact always contends on the same private document, even when
        // separate callers generated different request IDs/timestamps.
        const key=createHash('sha256').update(JSON.stringify([record.projectId,record.documentArtifactReference])).digest('hex');
        requestLock=this.db.collection('projects').doc(record.projectId).collection('reportCertificationRequestLocks').doc(key);
        const lock=await transaction.get(requestLock);
        let existing:any;
        if(lock.exists){
          const link=lock.data();
          if(link?.documentArtifactReference!==record.documentArtifactReference||link?.documentArtifactHash!==record.documentArtifactHash||typeof link?.certificationId!=='string'||! /^[A-Za-z0-9_-]{1,1500}$/.test(link.certificationId))throw Error('REPORT_CERTIFICATION_REQUEST_CONFLICT');
          existing=(await transaction.get(this.ref(record.projectId,link.certificationId))).data();
          if(!existing)throw Error('REPORT_CERTIFICATION_REQUEST_CONFLICT');
        }else{
          const prior=await transaction.get(this.db.collection('projects').doc(record.projectId).collection(this.collection).where('documentArtifactReference','==',record.documentArtifactReference).limit(2));
          if(prior.docs.length>1)throw Error('REPORT_CERTIFICATION_REQUEST_CONFLICT');
          existing=prior.docs[0]?.data();
        }
        if(existing){
          if(existing.projectId!==record.projectId||existing.documentArtifactReference!==record.documentArtifactReference||existing.documentArtifactHash!==record.documentArtifactHash||existing.status!=='PENDING_CERTIFICATION'||existing.published!==false||typeof existing.certificationId!=='string'||! /^[A-Za-z0-9_-]{1,1500}$/.test(existing.certificationId))throw Error('REPORT_CERTIFICATION_REQUEST_ALREADY_DECIDED_OR_CONFLICT');
          if(!lock.exists)transaction.create(requestLock,{documentArtifactReference:record.documentArtifactReference,documentArtifactHash:record.documentArtifactHash,certificationId:existing.certificationId});
          return existing;
        }
      }
      const existingFingerprint = await transaction.get(fingerprintRef);
      if (existingFingerprint.exists) {
        const existing = await transaction.get(this.ref(record.projectId, record[this.idField]));
        if (!existing.exists) throw new Error("REPORT_DECISION_INCONSISTENT_AUDIT");
        return existing.data();
      }
      if(this.collection==='reportCertifications'&&event.eventType==='REPORT_CERTIFICATION_REJECTED'){
        const prior=(await transaction.get(this.ref(record.projectId,record[this.idField]))).data();
        if(record.status!=='REJECTED'||!prior||prior.status!=='PENDING_CERTIFICATION'||prior.projectId!==record.projectId||prior.documentArtifactReference!==record.documentArtifactReference||prior.documentArtifactHash!==record.documentArtifactHash||prior.reportSnapshotId!==record.reportSnapshotId||prior.documentModelId!==record.documentModelId||typeof record.rejectionReason!=='string'||!record.rejectionReason.trim()||record.rejectionReason.length>4000)throw Error('REPORT_CERTIFICATION_REJECTION_STALE_OR_INVALID');
      }
      if(this.collection==='reportCertifications'&&event.eventType==='REPORT_CERTIFIED'){
        for(const prior of superseded){
          if(prior.projectId!==record.projectId)throw Error('REPORT_DECISION_CROSS_PROJECT');
          if(prior.supersededByCertificationId!==record.certificationId)throw Error('REPORT_CERTIFICATION_TRANSITION_INVALID');
          const current=(await transaction.get(this.ref(record.projectId,prior[this.idField]))).data();
          if(!current||!['PENDING_CERTIFICATION','CERTIFIED'].includes(current.status)||current.projectId!==record.projectId||current.documentArtifactReference!==prior.documentArtifactReference||current.documentArtifactHash!==prior.documentArtifactHash)throw Error('REPORT_CERTIFICATION_TRANSITION_STALE');
        }
      }
      for (const prior of superseded) {
        if (prior.projectId !== record.projectId) throw new Error("REPORT_DECISION_CROSS_PROJECT");
        transaction.set(this.ref(record.projectId, prior[this.idField]), prior);
      }
      transaction.set(this.ref(record.projectId, record[this.idField]), record);
      if(requestLock)transaction.create(requestLock,{documentArtifactReference:record.documentArtifactReference,documentArtifactHash:record.documentArtifactHash,certificationId:record.certificationId});
      const eventId = `evt-${fingerprint.substring(0,16)}`;
      const timestamp = new Date().toISOString();
      transaction.create(this.db.collection("geoint_event_logs").doc(eventId), {
        eventId, eventType: event.eventType, timestamp, expedienteId: event.expedienteId,
        traceabilityId: event.traceabilityId, actor: event.actor, source: event.source, status: event.status,
        payload: { entityType: event.entityType, entityId: event.entityId, ...event.metadata },
      });
      transaction.create(fingerprintRef, { fingerprint, eventId, expedienteId: event.expedienteId,
        traceabilityId: event.traceabilityId, eventType: event.eventType, entityId: event.entityId, status: event.status, createdAt: timestamp });
      return record;
    });
  }
}
export class AdminInstitutionalCertificationRepository extends AdminDecisionRepository implements InstitutionalCertificationRepository {
  constructor() { super("reportCertifications", "certificationId"); }
  create(record: InstitutionalReportCertification, event?: GeointOutboxEventPayload) { return this.commit(record, [], event, record.status==='PENDING_CERTIFICATION'||event?.eventType==='REPORT_CERTIFICATION_REQUESTED'); }
  save(record: InstitutionalReportCertification, event?: GeointOutboxEventPayload) { return this.commit(record, [], event); }
  certifyAndSupersede(record: InstitutionalReportCertification, superseded: InstitutionalReportCertification[], event?: GeointOutboxEventPayload) { return this.commit(record, superseded, event); }
}
export class AdminInstitutionalPublicationRepository extends AdminDecisionRepository implements InstitutionalPublicationRepository {
  constructor() { super("reportPublications", "publicationId"); }
  create(record: InstitutionalReportPublication, event?: GeointOutboxEventPayload) { return this.commit(record, [], event); }
  save(record: InstitutionalReportPublication, event?: GeointOutboxEventPayload) { return this.commit(record, [], event); }
  publishAndSupersede(record: InstitutionalReportPublication, superseded: InstitutionalReportPublication[], event?: GeointOutboxEventPayload) { return this.commit(record, superseded, event); }
}
