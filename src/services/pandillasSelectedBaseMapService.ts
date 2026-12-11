import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {getInstitutionalAccessPool} from '@/lib/db';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasDcahCandidateReader} from './pandillasDcahCandidateReader';
import {resolveLegacyPandillasCustody} from '@/modules/pandillas/pandillasMasterContracts';
import {parseReportGangIds,reportContextId} from '@/modules/pandillas/pandillasReportDraftContract';
import {parseSelectedBaseMap} from '@/modules/pandillas/pandillasSelectedBaseMapContract';
import {parseBaseMapLink} from '@/modules/pandillas/pandillasBaseMapLink';
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
/** Read-only map selection, independent of a saved report or active case. Every
 * MASTER custody requires current READ. Names never resolve geography. */
export function createPandillasSelectedBaseMapService(overrides:Partial<{
 database:typeof getInstitutionalAdminDb;identity:typeof resolveInstitutionalSessionIdentity;
 authorize:typeof authorizeInstitutionalProjectAccess;reader:ReturnType<typeof createPandillasDcahCandidateReader>;
}>={}){
 const deps={database:getInstitutionalAdminDb,identity:resolveInstitutionalSessionIdentity,authorize:authorizeInstitutionalProjectAccess,
  reader:createPandillasDcahCandidateReader({query:async(_sql,values)=>getInstitutionalAccessPool().query('SELECT * FROM public.ceipol_dcah_candidate_read($1,$2)',values)}),...overrides};
 const fail=(code='BASE_MAP_DENIED'):never=>{throw Error(code);};
 const active=(data:any)=>{if(!data||data.deleted!==undefined&&data.deleted!==false||data.estado==='ARCHIVADO'||data.status==='ARCHIVADO')return fail();};
 return {async read(token:unknown,input:unknown){
  if(typeof token!=='string'||!token)return fail('BASE_MAP_UNAUTHENTICATED');
  let ids:string[];try{ids=parseReportGangIds(input);}catch{return fail('BASE_MAP_INVALID');}
  if(!ids.length)return fail('BASE_MAP_INVALID');if(ids.length>20)return fail('BASE_MAP_LIMIT');
  const actor=await deps.identity(token);if(!reportContextId(actor.institutionalUserId))return fail();
  async function context(){
   const current=await deps.identity(token);if(current.institutionalUserId!==actor.institutionalUserId)return fail();
   const db=deps.database();return db.runTransaction(async tx=>{
    const snapshots=await Promise.all(ids.map(id=>tx.get(db.doc('pandillas/'+id))));
    const masters=snapshots.map((s,i)=>{const data=s.data();active(data);if(data!.id!==undefined&&data!.id!==ids[i])return fail();
     const custody=resolveLegacyPandillasCustody({id:ids[i],projectId:data!.projectId}).custodyProjectId;
     if(!reportContextId(custody))return fail();return {id:ids[i],custody,data:data!};});
    for(const custody of new Set(masters.map(m=>m.custody))){
     active((await tx.get(db.doc('projects/'+custody))).data());
     const r=await deps.authorize({sessionToken:token,projectId:custody,action:'READ'});
     if(!r.allowed||r.projectId!==custody||r.actor.institutionalUserId!==actor.institutionalUserId)return fail();
    }
    const rows=await Promise.all(masters.map(async m=>{
     const linkData=(await tx.get(db.doc(`projects/${m.custody}/pandillasBaseMapLinks/${m.id}`))).data();
     const link=linkData?parseBaseMapLink(linkData,m.id,m.custody,m.data.coloniasAsociadas):null;
     return {id:m.id,custody:m.custody,name:typeof m.data.nombre==='string'?m.data.nombre.slice(0,160):m.id,link,
      nominal:m.data.asociacionesTerritorialesNominalesPendientes??null,documented:m.data.zonasInfluenciaDocumentadas??null};
    }));
    if(rows.reduce((n,m)=>n+(m.nominal?.items?.length??0)+(m.documented?.items?.length??0),0)>20)return fail('BASE_MAP_LIMIT');
    return rows;
   });
  }
  const initial=await context(),fingerprint=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex'),key=fingerprint(initial);
  const fresh=async()=>{if(fingerprint(await context())!==key)return fail('BASE_MAP_CONFLICT');};
  const gangs=[];
  for(const row of initial){await fresh();
   const master={id:row.id,...(row.nominal?{asociacionesTerritorialesNominalesPendientes:row.nominal}:{}),...(row.documented?{zonasInfluenciaDocumentadas:row.documented}:{})};
   let result;
   if(row.link){
    const resolved=await deps.reader.readBaseCartographyGeometry({datasetVersionId:row.link.datasetVersionId,cvegeo:row.link.cvegeo,municipalityCode:row.link.municipalityCode});
    if(resolved.status==='BASE_CARTOGRAPHY_RESOLVED'&&(resolved.value.geometryFingerprint!==row.link.geometryFingerprint||resolved.value.sourcePackageSha256!==row.link.sourcePackageSha256))return fail('BASE_MAP_UNAVAILABLE');
    result={status:'REVIEW_PROPOSALS_ONLY' as const,items:[{referenceId:row.link.decisionReference,kind:'BASE_MAP_CONFIRMED_REFERENCE',...resolved,status:resolved.status==='BASE_CARTOGRAPHY_RESOLVED'?'CANDIDATE_RESOLVED' as const:resolved.status}]};
   }else result=await deps.reader.resolveMasterReferences(row.id,master,'BASE_CARTOGRAPHY');await fresh();
   if(result.status==='REVIEW_PROPOSALS_ONLY'){
    const refs=row.link?[{kind:'BASE_MAP_CONFIRMED_REFERENCE',id:row.link.decisionReference,r:row.link}]:[...(row.nominal?.items??[]).filter((r:any)=>r.lifecycleStatus==='ACTIVE').map((r:any)=>({kind:'NOMINAL_MIGRATION_PROPOSAL',id:r.associationId,r})),
     ...(row.documented?.items??[]).filter((r:any)=>['PENDING','VALIDATED'].includes(r.reviewStatus)).map((r:any)=>({kind:'DOCUMENTED_REFERENCE_REVIEW',id:r.zoneReferenceId,r}))];
    if(result.items.length!==refs.length||new Set(result.items.map(i=>i.kind+':'+i.referenceId)).size!==refs.length)return fail('BASE_MAP_UNAVAILABLE');
    for(const item of result.items){const ref=refs.find(r=>r.id===item.referenceId&&r.kind===item.kind);if(!ref)return fail('BASE_MAP_UNAVAILABLE');
     if('value' in item&&item.value&&(item.value.cvegeo!==ref.r.cvegeo||item.value.municipalityCode!==ref.r.municipalityCode
      ||ref.r.datasetVersionId!==undefined&&item.value.datasetVersionId!==ref.r.datasetVersionId))return fail('BASE_MAP_UNAVAILABLE');}
   }
   gangs.push({gangId:row.id,gangName:row.name,...result});
  }
  await fresh();
  const result=parseSelectedBaseMap({schemaVersion:'PANDILLAS_SELECTED_BASE_MAP_V1',gangIds:ids,gangs,canExecute:false,associationsApproved:false,radiiApproved:false},ids);
  if(Buffer.byteLength(JSON.stringify(result))>4*1024*1024)return fail('BASE_MAP_LIMIT');return result;
 }};
}
