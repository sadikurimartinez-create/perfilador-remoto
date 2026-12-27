/** Documentary completeness is independent of admission as an analytical fact.
 * Built only from persisted, authorized collections at the server boundary. */
export interface ReportDocumentaryItem {
  itemId:string; sourceId:string; identityIds:string[]; collection:'photos'|'documents'|'intelligence_cycle_evidence';
  kind:'IMAGE'|'ATTACHMENT'; title:string; context:string; reference:string;
  storagePath?:string; sha256?:string; mimeType:string; capturedAt?:string; registeredAt?:string;
  geographyRole:string; geographyId?:string; locationLabel?:string; coordinates?:unknown;
  reviewState:string; historical:boolean;
}
const text=(...v:unknown[])=>v.find(x=>typeof x==='string'&&x.trim()) as string|undefined;
function date(value:any):string|undefined {
  const milliseconds=typeof value==='number'?value:typeof value?.toMillis==='function'?value.toMillis():
    typeof value?.seconds==='number'?value.seconds*1000:typeof value?._seconds==='number'?value._seconds*1000:Date.parse(value);
  return Number.isFinite(milliseconds)?new Date(milliseconds).toISOString():undefined;
}
export function buildReportDocumentaryInventory(project:any,projectId:string):ReportDocumentaryItem[]{
  const removed=new Set(project.deletedEvidenceIds??[]),out:ReportDocumentaryItem[]=[];
  const documentIds=new Set((project.documents??[]).flatMap((r:any)=>[r.id,r.evidenceId,r.sourceDocumentId].filter(Boolean)));
  for(const collection of ['photos','documents','intelligence_cycle_evidence'] as const){
    const records=collection==='photos'?[...(project.album??[]),...(project.photoEvidence??[]).filter((r:any)=>![r.id,r.evidenceId,r.sourceDocumentId].some(id=>documentIds.has(id)))]:collection==='documents'?project.documents??[]:project.institutionalCycleEvidence??[];
    const seen=new Set<string>();
    for(const record of records){
      if(!record||record.deleted||record.lifecycleDeletionPending||['ARCHIVADO','DELETED'].includes(record.status??record.estado))continue;
      const sourceId=text(record.id,record.evidenceId);if(!sourceId)throw Error('REPORT_DOCUMENTARY_ID_REQUIRED');
      const identityIds=[sourceId,record.evidenceId,record.sourceEvidenceId,record.sourceDocumentId,record.multimodalEvidence?.documentId].filter((v):v is string=>typeof v==='string'&&!!v);
      if(identityIds.some(id=>removed.has(id))||seen.has(sourceId))continue;seen.add(sourceId);
      const owner=text(record.projectId,record.expedienteId,record.multimodalEvidence?.expedienteId);
      if(owner&&owner!==projectId)throw Error('REPORT_DOCUMENTARY_CROSS_PROJECT:'+sourceId);
      const mimeType=text(record.mimeType,record.type,record.multimodalEvidence?.mimeType)??'';
      const kind=collection==='photos'||mimeType.startsWith('image/')?'IMAGE':'ATTACHMENT';
      const storagePath=text(record.storagePath,record.multimodalEvidence?.storageReference);
      const reference=storagePath?'storage:'+storagePath:text(record.previewUrl,record.url,record.imageUrl,record.dataUrl)??'';
      const rawHash=text(record.multimodalEvidence?.forensicIntegrity?.rawSha256,record.forensicIntegrity?.rawSha256,record.rawSha256,record.sha256);
      out.push({itemId:'documentary-'+collection+'-'+encodeURIComponent(sourceId),sourceId,identityIds,collection,kind,
        title:text(record.title,record.caption,record.name)??(collection==='photos'?'Fotografía de campo':'Anexo documental'),
        context:text(record.context,record.comentario,record.multimodalEvidence?.analystContext,collection==='intelligence_cycle_evidence'?record.description:undefined)??'',reference,
        ...(storagePath?{storagePath}:{}),...(rawHash?{sha256:rawHash.replace(/^sha256:/,'').toLowerCase()}:{}),mimeType,
        capturedAt:date(record.capturedAt??record.timestamp??record.date??record.fecha),registeredAt:date(record.createdAt??record.registeredAt),
        geographyRole:text(record.geometryRole,record.territorialRef?.role)??(record.isGeometry?'GEOGRAPHY':'INDEPENDENT'),
        geographyId:text(record.geographyId),locationLabel:text(record.locationName,record.address,record.referenceLocation?.label),
        coordinates:record.coordinates??record.referenceLocation?.coordinates??(Number.isFinite(record.lat)&&Number.isFinite(record.lng)?{lat:record.lat,lng:record.lng}:undefined),
        reviewState:text(record.humanValidationStatus,record.multimodalEvidence?.humanValidation?.status,record.multimodalEvidence?.humanValidationStatus)??'NO_CONSIGNADA',
        historical:!!record.replacedByInitialPhotoId});
    }
  }
  return out.sort((a,b)=>a.itemId.localeCompare(b.itemId));
}
