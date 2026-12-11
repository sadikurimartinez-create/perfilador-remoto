import 'server-only';
import {createHash} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {createPandillasReportDraftService} from './pandillasReportDraftService';
import {createPandillasReportExecutionContext} from './pandillasReportExecutionContext';
import {createPandillasLimitedTrialService} from './pandillasLimitedTrialService';
import {queryScincePrivateReportCircle} from '@/lib/scinceReportCircleQuery';
import {projectScinceReportEvidence,readScinceReportArchive,scinceContextProfile} from '@/lib/scinceReportArchive';
import {CONTEXT_INDICATORS,type SocioeconomicContextView} from '@/modules/pandillas/pandillasSocioeconomicContext';
import {REPORT_AREA_CLASSES} from '@/modules/pandillas/pandillasReportPlan';
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
type Dependencies={database:typeof getInstitutionalAdminDb;authorize:typeof authorizeInstitutionalProjectAccess;
 drafts:ReturnType<typeof createPandillasReportDraftService>;contexts:ReturnType<typeof createPandillasReportExecutionContext>;
 trials:ReturnType<typeof createPandillasLimitedTrialService>;query:typeof queryScincePrivateReportCircle;now:()=>string};
/** A separately persisted, immutable context. Generating it never certifies,
 * admits a source globally, or changes the limited territorial authorization. */
export function createPandillasSocioeconomicContextService(overrides:Partial<Dependencies>={}){
 const deps={database:getInstitutionalAdminDb,authorize:authorizeInstitutionalProjectAccess,drafts:createPandillasReportDraftService(),
  contexts:createPandillasReportExecutionContext(),trials:createPandillasLimitedTrialService(),query:queryScincePrivateReportCircle,now:()=>new Date().toISOString(),...overrides};
 async function scope(token:unknown,projectId:string,version:number){
  const draft=await deps.drafts.read(token,projectId);
  if(!draft?.reportIdentity||draft.version!==version||!draft.selectedGangIds.length)throw Error('REPORT_CONTEXT_SAVE_REQUIRED');
  const classes=draft.plan.areaClassifications;
  if(!classes||draft.selectedGangIds.some(id=>!classes[id]?.length))throw Error('REPORT_CONTEXT_CLASSIFICATION_REQUIRED');
  const context=await deps.contexts.read(token,projectId,version);
  const id=hash([draft.reportIdentity.id,draft.selectedGangIds,Object.entries(classes).sort(),context.gangs]);
  return {draft,context,id,ref:deps.database().doc(`projects/${projectId}/pandillasSocioeconomicContexts/${id}`)};
 }
 async function permission(token:unknown,projectId:string,actor:string){
  const r=await deps.authorize({sessionToken:token,projectId,action:'ANALYZE_SCINCE'});
  if(!r.allowed||r.projectId!==projectId||r.actor.institutionalUserId!==actor)throw Error('REPORT_CONTEXT_DENIED');
 }
 async function read(token:unknown,projectId:string,version:number):Promise<SocioeconomicContextView|null>{
  const s=await scope(token,projectId,version),stored=(await s.ref.get()).data();
  if(!stored)return null;if(stored.status!=='READY')throw Error('REPORT_CONTEXT_PREVIOUS_ATTEMPT_UNCONFIRMED');
  const v=stored.view as SocioeconomicContextView;
  if(stored.ownerUserId!==s.context.actorId||v?.id!==s.id||v.reportId!==s.draft.reportIdentity!.id||v.schemaVersion!=='PANDILLAS_SOCIOECONOMIC_CONTEXT_V1'
   ||v.status!=='READY'||v.referenceYear!==2020||!Array.isArray(v.coveredIndicators)||v.sha256!==hash([v.renderedText,v.coveredIndicators]))throw Error('REPORT_CONTEXT_INTEGRITY');
  await deps.contexts.revalidate(token,projectId,version,s.context.contextFingerprint);
  // Versioned read projection: preserve the original immutable view and archives.
  // Reformat existing evidence without querying INEGI or changing stored facts.
  const profiles:string[]=[];
  for(let i=0;i<s.context.gangs.length;i++){
   const source=(await s.ref.collection('sources').doc(String(i)).get()).data();
   if(!source?.archive||source.gangId!==s.context.gangs[i].id)throw Error('REPORT_CONTEXT_INTEGRITY');
   const snapshot=readScinceReportArchive(source.archive);
   const heading=v.renderedText.split('\n\n').filter(t=>t.includes('Radio de referencia:')&&t.includes(' · '))[i];
   profiles.push(heading??`Área ${i+1}`, ...scinceContextProfile(snapshot));
  }
  const renderedText=['CONTEXTO SOCIOECONÓMICO',`Informe: ${v.folio}`,'Fuente: INEGI, Censo de Población y Vivienda 2020.',...profiles,'Borrador pendiente de revisión.'].join('\n\n');
  await deps.contexts.revalidate(token,projectId,version,s.context.contextFingerprint);
  return {...structuredClone(v),renderedText,sha256:hash([renderedText,v.coveredIndicators])};
 }
 return {read,async generate(token:unknown,projectId:string,version:number):Promise<SocioeconomicContextView>{
  const s=await scope(token,projectId,version),actor=s.context.actorId;await permission(token,projectId,actor);
  // Resolve every selected territory BEFORE acquiring or creating a run marker.
  // The trial currently admits only its two explicitly approved gang/area pairs.
  const scopes=[];
  for(const gang of s.context.gangs){
   const narrowed={...s.context,selectedGangIds:[gang.id],gangs:[gang],plan:{...s.context.plan,selectedSources:['scince' as const]}};
   const resolved=await deps.trials.resolve(token,narrowed);if(!resolved)throw Error('REPORT_CONTEXT_AREA_NOT_AUTHORIZED');scopes.push(resolved);
  }
  await deps.contexts.revalidate(token,projectId,version,s.context.contextFingerprint);
  const exists=await deps.database().runTransaction(async tx=>{const prior=await tx.get(s.ref);if(prior.exists)return true;
   tx.create(s.ref,{schemaVersion:'PANDILLAS_CONTEXT_ATTEMPT_V1',status:'RUNNING',ownerUserId:actor,reportId:s.draft.reportIdentity!.id,createdAt:deps.now(),draftVersion:version});return false;});
  if(exists){const prior=await read(token,projectId,version);if(!prior)throw Error('REPORT_CONTEXT_PREVIOUS_ATTEMPT_UNCONFIRMED');return prior;}
  try{
   const sections:string[]=['CONTEXTO SOCIOECONÓMICO',`Informe: ${s.draft.reportIdentity!.folio}`,'Fuente: INEGI, Censo de Población y Vivienda 2020. Año de referencia: 2020.'];
   for(const [index,resolved] of scopes.entries()){
    await permission(token,projectId,actor);await deps.contexts.revalidate(token,projectId,version,s.context.contextFingerprint);
    // Recheck the revocable territorial decision before every actual query.
    const gang=s.context.gangs[index];if(!await deps.trials.resolve(token,{...s.context,selectedGangIds:[gang.id],gangs:[gang],plan:{...s.context.plan,selectedSources:['scince']}}))throw Error('REPORT_CONTEXT_AREA_NOT_AUTHORIZED');
    const territory=resolved.territories[0],c=territory.coverage!;
    const raw=await deps.query(c.center.lat,c.center.lng,c.radiusMeters,projectId);
    if(!raw.exito||!raw.officialSnapshotArchive)throw Error('REPORT_CONTEXT_SOURCE_UNAVAILABLE');
    const projected=projectScinceReportEvidence({source:'INEGI_SCINCE',result:raw}) as any;
    const review=projected.result.circle,distribution=projected.result.sourceUnitDistribution;
    const classification=s.draft.plan.areaClassifications![gang.id].map(kind=>REPORT_AREA_CLASSES.find(a=>a.id===kind)!.label).join(', ');
    sections.push(`${territory.colonyName} · ${classification} · Radio de referencia: ${c.radiusMeters} m.`,
     'La clasificación es una solicitud del analista; no acredita control territorial. El círculo puede incluir áreas vecinas.');
    for(const code of CONTEXT_INDICATORS){
     const aggregate=review.aggregateIndicators.find((i:any)=>i.code===code),row=distribution.indicators.find((i:any)=>i.code===code);
     if(aggregate?.status==='ADMISSIBLE'&&aggregate.value!==null)sections.push(`${aggregate.name}: ${aggregate.value} (unidades censales completas seleccionadas; no total exacto del círculo).`);
     else if(row)sections.push(`${row.name}: sin total admisible del área. Entre ${row.availableUnits} unidades con dato: mínimo ${row.minimum??'sin dato'}, mediana ${row.median??'sin dato'}, máximo ${row.maximum??'sin dato'}.`);
    }
    sections.push(`Distribución de unidades fuente completas: ${distribution.selectedUnits}; parcialmente intersectadas: ${distribution.partiallyIntersectingUnits}. No equivale a población de toda la colonia ni a una estimación actual.`,
     `Huella de fuente: ${raw.officialSnapshotArchive.snapshotFingerprint}.`);
    // Keep the original verifiable archive apart from the small view/manifest.
    await s.ref.collection('sources').doc(String(index)).create({source:'INEGI_SCINCE',gangId:gang.id,territoryReferenceId:territory.referenceId,geometryFingerprint:territory.geometryFingerprint,archive:raw.officialSnapshotArchive});
   }
   sections.push('Las cifras demográficas no demuestran relación con robos ni responsabilidad de personas o pandillas. Contexto pendiente de revisión; generar no certifica ni publica.');
   const renderedText=sections.join('\n\n'),coveredIndicators=[...CONTEXT_INDICATORS];
   const view:SocioeconomicContextView={schemaVersion:'PANDILLAS_SOCIOECONOMIC_CONTEXT_V1',id:s.id,reportId:s.draft.reportIdentity!.id,folio:s.draft.reportIdentity!.folio,
    renderedText,coveredIndicators,sha256:hash([renderedText,coveredIndicators]),referenceYear:2020,status:'READY',reviewStatus:'PENDING_REVIEW'};
   await permission(token,projectId,actor);await deps.contexts.revalidate(token,projectId,version,s.context.contextFingerprint);
   await deps.database().runTransaction(async tx=>{const prior=await tx.get(s.ref);if(prior.data()?.status!=='RUNNING'||prior.data()?.ownerUserId!==actor)throw Error('REPORT_CONTEXT_CONFLICT');
    tx.set(s.ref,{...prior.data(),status:'READY',view,finishedAt:deps.now()});});return (await read(token,projectId,version))!;
  }catch(error){
   // No restart on timeout/unknown outcome. A source object may already exist.
   try{await deps.database().runTransaction(async tx=>{const prior=await tx.get(s.ref);if(prior.data()?.status==='RUNNING')tx.set(s.ref,{...prior.data(),status:'UNCONFIRMED',finishedAt:deps.now()});});}catch{}
   throw error;
  }
 }};
}
