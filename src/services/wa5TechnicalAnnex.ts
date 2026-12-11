import 'server-only';
import {createHash} from 'node:crypto';
import {getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {validAuthorizationId} from './institutionalAuthorizationProjectionService';
import type {Wa5DocB} from './wa5Client';
export type Wa5AnnexEnvelope={schema:'WA5_TECHNICAL_ANNEX_V1';projectId:string;exportId:string;taskingId:string;actorId:string;createdAt:string;doc_b:Wa5DocB};
export interface Wa5AnnexStore {save(value:Wa5AnnexEnvelope):Promise<void>;read(projectId:string,exportId:string):Promise<Wa5AnnexEnvelope>;}
function artifactPath(projectId:string,exportId:string){if(!validAuthorizationId(projectId)||! /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(exportId))throw Error('WA5_ANNEX_INVALID');return 'wa5-technical-annexes/'+projectId+'/'+exportId+'.json';}
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
/** Private, deny-by-default storage namespace. No Firebase download token or signed URL. */
export const wa5TechnicalAnnexStore:Wa5AnnexStore={
 async save(value){const file=getInstitutionalAdminBucket().file(artifactPath(value.projectId,value.exportId)),bytes=Buffer.from(JSON.stringify(value));
 await file.save(bytes,{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/json',cacheControl:'private, no-store',metadata:{sha256:sha(bytes),projectId:value.projectId,exportId:value.exportId,kind:'WA5_TECHNICAL_ANNEX'}}});},
 async read(projectId,exportId){const file=getInstitutionalAdminBucket().file(artifactPath(projectId,exportId)),[metadata]=await file.getMetadata();
 if(!Number.isSafeInteger(Number(metadata.size))||Number(metadata.size)>18*1024*1024||metadata.metadata?.projectId!==projectId||metadata.metadata?.exportId!==exportId)throw Error('WA5_ANNEX_INTEGRITY');
 const [bytes]=await file.download();if(sha(bytes)!==metadata.metadata?.sha256)throw Error('WA5_ANNEX_INTEGRITY');
 const value=JSON.parse(bytes.toString('utf8')) as Wa5AnnexEnvelope;if(value.schema!=='WA5_TECHNICAL_ANNEX_V1'||value.projectId!==projectId||value.exportId!==exportId||value.doc_b.export_id!==exportId)throw Error('WA5_ANNEX_INTEGRITY');return value;
 }
};
