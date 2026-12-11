import 'server-only';
import {projectPresentationArtifacts} from './artifactPresentation';
import {buildFinalProduct} from './finalProduct';
import {randomUUID,createHash} from 'crypto';
import {getPool} from '@/lib/db';
import {AnalysisError,assertCurrentPlan} from './model';
import {readAnalysis,readPreparedSnapshot} from './repository';
import {assertExecutionFeasible,executeMining} from './mining';
import {parseExecutionSpec} from './executionSpec';
import {prepareGoogleMiningMaps} from './googleReportMaps';
import {buildInstitutionalReport} from './institutionalReportModel';
import {artifactBytes,renderInstitutionalReports} from './institutionalReportRenderer';
import type {AnalysisRun,GeneratedArtifact} from './executionTypes';
import type {DocumentGovernance} from '@/utils/documentGovernance';
const engine='INCIDENCE_MINING_V1';
export async function listAnalysisRuns(owner:string,analysisId:string):Promise<AnalysisRun[]>{
  await readAnalysis(owner,analysisId);
  const result=await getPool().query(`SELECT r.id,r.plan_id::text AS "planId",r.plan_version AS "planVersion",r.status,r.error,
    r.created_at AS "createdAt",r.lease_until AS "leaseUntil",r.spec->'presentationBindings' AS "presentationBindings",
    COALESCE((SELECT jsonb_agg(jsonb_build_object('key',a.key,'name',a.name,'mime',a.mime,'bytes',octet_length(a.content),'sha256',a.sha256) ORDER BY a.key)
      FROM public.incidence_analysis_artifacts a WHERE a.run_id=r.id),'[]'::jsonb) AS artifacts
    FROM public.incidence_analysis_runs r WHERE r.analysis_id=$1 ORDER BY r.created_at DESC LIMIT 100`,[analysisId]);
  return result.rows.map(({presentationBindings,...r})=>({...r,artifacts:projectPresentationArtifacts(r.artifacts,presentationBindings),createdAt:new Date(r.createdAt).toISOString(),leaseUntil:new Date(r.leaseUntil).toISOString()}));
}
export async function runValidatedAnalysis(owner:string,analysisId:string,revision:number,refresh=false,governance?:DocumentGovernance){
  const record=await readAnalysis(owner,analysisId);
  if(record.revision!==revision)throw new AnalysisError('REVISION_CONFLICT',409);
  const plan=assertCurrentPlan(record);
  if(record.status!=='VALIDATED'||!plan.validatedAt)throw new AnalysisError('VALIDATION_REQUIRED',409);
  if(!plan.execution||!plan.snapshotId||!plan.snapshotSha256)throw new AnalysisError('EXECUTABLE_PLAN_REQUIRED',409);
  const prepared=await readPreparedSnapshot(owner,analysisId,plan.snapshotId,plan.snapshotSha256),spec=parseExecutionSpec(plan.execution,record.input,prepared);
  assertExecutionFeasible(prepared,spec);
  const token=randomUUID();let runId=randomUUID(),refreshingCompleted=false;
  const client=await getPool().connect();
  try{
    await client.query('BEGIN');
    await client.query('SELECT id FROM public.incidence_analysis_processes WHERE id=$1 AND owner_id=$2 FOR UPDATE',[analysisId,owner]);
    const fresh=await readAnalysis(owner,analysisId,client);
    if(fresh.revision!==revision||fresh.status!=='VALIDATED'||assertCurrentPlan(fresh).id!==plan.id)throw new AnalysisError('REVISION_CONFLICT',409);
    const inserted=await client.query(`INSERT INTO public.incidence_analysis_runs(id,analysis_id,plan_id,plan_version,snapshot_id,spec,status,lease_token,lease_until)
      VALUES($1,$2,$3,$4,$5,$6::jsonb,'RUNNING',$7,now()+interval '180 seconds') ON CONFLICT(analysis_id,plan_id) DO NOTHING RETURNING id`,
      [runId,analysisId,plan.id,plan.version,plan.snapshotId,JSON.stringify(spec),token]);
    if(!inserted.rows.length){
      const existing=(await client.query("SELECT id,status,lease_until,engine_version,spec->'presentationBindings' AS bindings,spec->'presentationRefreshPending' AS pending FROM public.incidence_analysis_runs WHERE analysis_id=$1 AND plan_id=$2 FOR UPDATE",[analysisId,plan.id])).rows[0];
      if(!existing||existing.engine_version!==engine)throw new AnalysisError('RUN_VERSION_UNSUPPORTED',409);
      runId=existing.id;
      refreshingCompleted=(existing.status==='COMPLETED'&&refresh)||existing.pending===true;
      if(existing.status==='COMPLETED'&&!refresh){
        if(existing.bindings){await client.query('COMMIT');return {runId,alreadyCompleted:true};}
        const stored=await client.query('SELECT key,name,mime,content,sha256 FROM public.incidence_analysis_artifacts WHERE run_id=$1',[runId]);

        const modern=prepared.preparationVersion==='MINING_INFORMATION_V2';
        const missing=modern?['institutional-word','institutional-pdf'].filter(key=>!stored.rows.some(a=>a.key===key)):stored.rows.some(a=>a.key==='final-product')?[]:['final-product'];
        if(missing.length){
          if(!stored.rows.length)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
          for(const a of stored.rows)if(createHash('sha256').update(a.content).digest('hex')!==a.sha256)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
          const previous:GeneratedArtifact[]=stored.rows.filter(a=>!['institutional-word','institutional-pdf','final-product'].includes(a.key)).map(a=>({...a,content:a.content.toString('utf8')}));
          const reports=modern?await renderInstitutionalReports({...buildInstitutionalReport(record,prepared,spec,previous),...(governance?{governance}:{})}):[buildFinalProduct(record,prepared,spec,previous)];
          const additions=reports.filter(a=>missing.includes(a.key));
          if(additions.reduce((sum,a)=>sum+artifactBytes(a).length,stored.rows.reduce((sum,a)=>sum+a.content.length,0))>40*1024*1024)throw new AnalysisError('PRODUCT_SIZE_LIMIT',413);
          for(const report of additions){const content=artifactBytes(report);await client.query('INSERT INTO public.incidence_analysis_artifacts(run_id,key,name,mime,content,sha256) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(run_id,key) DO NOTHING',[runId,report.key,(governance?.folio??record.registration)+'-v.'+(governance?.version??plan.version)+'-'+report.name,report.mime,content,createHash('sha256').update(content).digest('hex')]);}
        }
        await client.query('COMMIT');return {runId,alreadyCompleted:true};
      }
      if(existing.status==='RUNNING'&&new Date(existing.lease_until).getTime()>Date.now())throw new AnalysisError('RUN_BUSY',409);
      await client.query(`UPDATE public.incidence_analysis_runs SET status='RUNNING',error=NULL,lease_token=$2,lease_until=now()+interval '180 seconds',spec=jsonb_set(spec,'{presentationRefreshPending}',to_jsonb($3::boolean),true) WHERE id=$1`,[runId,token,refreshingCompleted]);
    }
    await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  try{
    let artifacts=executeMining(prepared,spec,record.registration);
    if(prepared.preparationVersion==='MINING_INFORMATION_V2'){
      artifacts=await prepareGoogleMiningMaps(prepared,spec,artifacts,{allowGridFallback:!refreshingCompleted});
      artifacts.unshift(...await renderInstitutionalReports({...buildInstitutionalReport(record,prepared,spec,artifacts),...(governance?{governance}:{})}));
    }else artifacts.unshift(buildFinalProduct(record,prepared,spec,artifacts));
    if(artifacts.reduce((sum,a)=>sum+artifactBytes(a).length,0)>40*1024*1024)throw new AnalysisError('PRODUCT_SIZE_LIMIT',413);
    await finishRun(runId,token,artifacts,governance?.folio??record.registration,governance?.version??plan.version,refreshingCompleted);
    return {runId,alreadyCompleted:false};
  }catch(e){
    const code=e instanceof AnalysisError?e.code:'MINING_FAILED';
    await getPool().query(`UPDATE public.incidence_analysis_runs SET status=$4,error=$3,spec=spec-'presentationRefreshPending' WHERE id=$1 AND lease_token=$2 AND status='RUNNING'`,[runId,token,code,refreshingCompleted?'COMPLETED':'FAILED']);
    throw e;
  }
}
async function finishRun(runId:string,token:string,artifacts:GeneratedArtifact[],registration:string,version:number,refresh=false){
  const client=await getPool().connect();
  try{
    await client.query('BEGIN');
    const row=await client.query(`SELECT id FROM public.incidence_analysis_runs WHERE id=$1 AND lease_token=$2 AND status='RUNNING' FOR UPDATE`,[runId,token]);
    if(!row.rows.length)throw new AnalysisError('RUN_LEASE_LOST',409);
    const existing=(await client.query('SELECT key,name,mime,content,sha256 FROM public.incidence_analysis_artifacts WHERE run_id=$1',[runId])).rows;
    const bindings:Record<string,string>={};
    for(const a of artifacts){
      if(!/^[-a-z0-9]{1,40}$/.test(a.key))throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
      const content=artifactBytes(a),sha=createHash('sha256').update(content).digest('hex');
      const reused=existing.find(e=>(e.key===a.key||e.key.endsWith('-'+a.key))&&e.sha256===sha&&e.mime===a.mime);
      if(reused&&createHash('sha256').update(reused.content).digest('hex')!==sha)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
      const physicalKey=reused?.key||(refresh?'asset-'+sha.slice(0,32)+'-'+a.key:a.key);
      const collision=existing.find(e=>e.key===physicalKey);if(collision&&(collision.sha256!==sha||collision.mime!==a.mime))throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
      if(!reused)await client.query('INSERT INTO public.incidence_analysis_artifacts(run_id,key,name,mime,content,sha256) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(run_id,key) DO NOTHING',[runId,physicalKey,registration+'-v.'+version+'-'+a.name,a.mime,content,sha]);
      bindings[a.key]=physicalKey;
    }
    const total=await client.query('SELECT COALESCE(SUM(octet_length(content)),0) AS bytes FROM public.incidence_analysis_artifacts WHERE run_id=$1',[runId]);if(Number(total.rows[0].bytes)>40*1024*1024)throw new AnalysisError('PRODUCT_SIZE_LIMIT',413);
    await client.query(`UPDATE public.incidence_analysis_runs SET status='COMPLETED',error=NULL,completed_at=now(),spec=jsonb_set(spec,'{presentationBindings}',$3::jsonb,true)-'presentationRefreshPending' WHERE id=$1 AND lease_token=$2`,[runId,token,JSON.stringify(bindings)]);
    await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
export async function readAnalysisArtifact(owner:string,analysisId:string,runId:string,key:string){
  await readAnalysis(owner,analysisId);
  if(!/^[a-f0-9-]{36}$/i.test(runId)||!/^[-a-z0-9]{1,80}$/.test(key))throw new AnalysisError('NOT_FOUND',404);
  const r=await getPool().query(`SELECT a.name,a.mime,a.content,a.sha256 FROM public.incidence_analysis_artifacts a
    JOIN public.incidence_analysis_runs r ON r.id=a.run_id WHERE r.analysis_id=$1 AND r.id=$2 AND a.key=COALESCE(r.spec->'presentationBindings'->>$3,CASE WHEN left($3,8)='history-' THEN substring($3 from 9) ELSE $3 END) AND r.status='COMPLETED'`,[analysisId,runId,key]);
  const artifact=r.rows[0] as {name:string;mime:string;content:Buffer;sha256:string}|undefined;
  if(!artifact)throw new AnalysisError('NOT_FOUND',404);
  if(createHash('sha256').update(artifact.content).digest('hex')!==artifact.sha256)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
  return artifact;
}
