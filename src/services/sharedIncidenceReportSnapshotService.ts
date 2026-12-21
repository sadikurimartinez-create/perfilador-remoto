import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPerfiladorInstitutionalIncidenceService,parsePerfiladorIncidenceInput} from './perfiladorInstitutionalIncidenceService';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {assertSharedIncidenceReportSnapshot,buildSharedIncidenceReportSnapshot,canonicalSharedIncidenceValue,sharedIncidenceScopeMatches,type SharedIncidenceReportSnapshot} from '@/utils/sharedIncidenceReportSnapshot';
const fingerprint=(v:unknown)=>createHash('sha256').update(canonicalSharedIncidenceValue(v)).digest('hex');
const available=(v:any)=>v&&(v.deleted===undefined||v.deleted===false)&&v.status!=='ARCHIVADO'&&v.estado!=='ARCHIVADO';
export function createSharedIncidenceSnapshotStore(db=getInstitutionalAdminDb()){
  return {async replace(snapshot:SharedIncidenceReportSnapshot,actorId:string,revalidate:()=>Promise<void>){
    const ref=db.collection('projects').doc(snapshot.expedienteId);
    const history=ref.collection('incidence_snapshot_history').doc(snapshot.exportId);
    await db.runTransaction(async transaction=>{
      await revalidate();
      const current=await transaction.get(ref),data=current.data();
      if(!current.exists||!available(data))throw Error('SHARED_INCIDENCE_SNAPSHOT_PROJECT_UNAVAILABLE');
      const geography=deserializeCanonicalGeographyFromFirestore(data!.canonicalGeography);
      assertSharedIncidenceReportSnapshot(snapshot,geography);
      if(!geography||fingerprint({geographyId:geography.geographyId,geometry:geography.geometry})!==snapshot.sharedInstitutionalSources.geographyFingerprint)throw Error('SHARED_INCIDENCE_SNAPSHOT_CONTEXT_CHANGED');
      transaction.create(history,{schemaVersion:'INCIDENCE_SNAPSHOT_ARCHIVE_V1',replacedAt:snapshot.createdAtReference,replacedBy:actorId,
        replacementId:snapshot.exportId,previousTopLevel:data!.crimeIncidenceExportContract??null,
        previousNested:data!.iaAnalysis?.crimeIncidenceExportContract??null});
      transaction.update(ref,{crimeIncidenceExportContract:snapshot,
        ...(data!.iaAnalysis?.crimeIncidenceExportContract!==undefined?{'iaAnalysis.crimeIncidenceExportContract':snapshot}:{})});
    });
    const verified=await ref.get();
    if(!verified.exists||canonicalSharedIncidenceValue(verified.data()?.crimeIncidenceExportContract)!==canonicalSharedIncidenceValue(snapshot))throw Error('SHARED_INCIDENCE_SNAPSHOT_VERIFY_FAILED');
  }};
}
export function createSharedIncidenceReportSnapshotService(overrides:Partial<{
  authorize:typeof authorizeInstitutionalProjectAccess;
  query:ReturnType<typeof createPerfiladorInstitutionalIncidenceService>['query'];
  replace:(snapshot:SharedIncidenceReportSnapshot,actorId:string,revalidate:()=>Promise<void>)=>Promise<void>;
  readProject:(projectId:string)=>Promise<Record<string,unknown>|null>;
  id:()=>string;
}>={}){
  const d={authorize:authorizeInstitutionalProjectAccess,query:createPerfiladorInstitutionalIncidenceService().query,
    readProject:async(projectId:string)=>{const snapshot=await getInstitutionalAdminDb().doc('projects/'+projectId).get();return snapshot.exists?snapshot.data()??null:null;},
    replace:(snapshot:SharedIncidenceReportSnapshot,actorId:string,revalidate:()=>Promise<void>)=>createSharedIncidenceSnapshotStore().replace(snapshot,actorId,revalidate),id:randomUUID,...overrides};
  return {async read(token:unknown,projectId:unknown){
    if(typeof projectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(projectId))throw Error('SHARED_INCIDENCE_INVALID');
    const access=await d.authorize({sessionToken:token,projectId,action:'READ'});
    if(!access.allowed||access.projectId!==projectId)throw Error('SHARED_INCIDENCE_DENIED');
    const project=await d.readProject(projectId);
    if(!available(project)||project?.lifecycleDeletionPending)throw Error('SHARED_INCIDENCE_SNAPSHOT_PROJECT_UNAVAILABLE');
    const fresh=await d.authorize({sessionToken:token,projectId,action:'READ'});
    if(!fresh.allowed||fresh.projectId!==projectId||fresh.actor.institutionalUserId!==access.actor.institutionalUserId||fresh.actor.role!==access.actor.role)throw Error('SHARED_INCIDENCE_DENIED');
    const snapshot=project!.crimeIncidenceExportContract??(project!.iaAnalysis as Record<string,unknown>|undefined)?.crimeIncidenceExportContract;
    if(!snapshot)return {status:'MISSING' as const,projectId,result:null};
    // Legacy products remain untouched; only a verified shared snapshot supports this summary.
    if(!(snapshot as any).sharedInstitutionalSources)return {status:'HISTORICAL' as const,projectId,result:null};
    assertSharedIncidenceReportSnapshot(snapshot);
    if(snapshot.expedienteId!==projectId||snapshot.sharedInstitutionalSources.projectId!==projectId)throw Error('SHARED_INCIDENCE_REPORT_INVALID');
    const geography=deserializeCanonicalGeographyFromFirestore(project!.canonicalGeography as Parameters<typeof deserializeCanonicalGeographyFromFirestore>[0]);
    const current=sharedIncidenceScopeMatches(snapshot.sharedInstitutionalSources,geography)&&geography&&snapshot.sharedInstitutionalSources.geographyFingerprint===fingerprint({geographyId:geography.geographyId,geometry:geography.geometry});
    return {status:current?'CURRENT' as const:'STALE' as const,projectId,result:snapshot.sharedInstitutionalSources};
  },async save(token:unknown,input:unknown){
    const request=parsePerfiladorIncidenceInput(input);
    const access=await d.authorize({sessionToken:token,projectId:request.projectId,action:'WRITE'});
    if(!access.allowed)throw Error('SHARED_INCIDENCE_DENIED');
    const geography=deserializeCanonicalGeographyFromFirestore(access.project.canonicalGeography as Parameters<typeof deserializeCanonicalGeographyFromFirestore>[0]);
    if(!geography||geography.validationStatus!=='VALID')throw Error('SHARED_INCIDENCE_GEOGRAPHY_REQUIRED');
    const result=await d.query(token,request);
    const selectionMatches='temporalScope' in request?result.temporalScope==='ALL_AVAILABLE'&&canonicalSharedIncidenceValue(result.selectedCategories)===canonicalSharedIncidenceValue(request.categories):result.from===request.from&&result.to===request.to;
    if(result.projectId!==request.projectId||!selectionMatches||result.radiusMeters!==request.radiusMeters
      ||result.geographyFingerprint!==fingerprint({geographyId:geography.geographyId,geometry:geography.geometry}))throw Error('SHARED_INCIDENCE_SNAPSHOT_CONTEXT_CHANGED');
    const snapshot=buildSharedIncidenceReportSnapshot(result,geography,d.id());
    const revalidate=async()=>{
      const fresh=await d.authorize({sessionToken:token,projectId:request.projectId,action:'WRITE'});
      if(!fresh.allowed||fresh.actor.institutionalUserId!==access.actor.institutionalUserId||fresh.actor.role!==access.actor.role||fresh.actor.username!==access.actor.username
        ||fingerprint(fresh.project.canonicalGeography)!==fingerprint(access.project.canonicalGeography))throw Error('SHARED_INCIDENCE_SNAPSHOT_CONTEXT_CHANGED');
    };
    await revalidate();await d.replace(snapshot,access.actor.institutionalUserId,revalidate);await revalidate();
    return {status:'SAVED',snapshotId:snapshot.exportId,queriedAt:snapshot.createdAtReference,previousSnapshotArchived:true,...('temporalScope' in request?{result}:{})};
  }};
}
