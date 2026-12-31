/** One-time, bounded history backfill. No collector deployment, acknowledgments,
 * source deletion, AI calls or canonical gang/member mutations. Default: dry run.
 * Credentials are inherited from the operator environment, never CLI arguments.
 * Requires explicit WA_CONTEXT_SSH_HOST/USER/KEY and the usual Firebase/WA config.
 */
const Module=require('node:module'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),req=Module.createRequire(root+'/package.json');
const apply=process.argv.slice(2).join()==='--apply';
if(process.argv.length>2&&!apply)throw Error('USE_NO_ARGUMENTS_OR_APPLY');
const load=Module._load;
Module._load=function(id,...args){if(id==='server-only')return {};if(id.startsWith('@/'))id=path.join(root,'src',id.slice(2));return load.call(this,id,...args);};
req('ts-node').register({transpileOnly:true,compilerOptions:{module:'CommonJS',moduleResolution:'Node'}});
const uuid=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value);
(async()=>{
 const host=process.env.WA_CONTEXT_SSH_HOST,user=process.env.WA_CONTEXT_SSH_USER,key=process.env.WA_CONTEXT_SSH_KEY,account=process.env.WA5_ACCOUNT_ID;
 if(!host||!/^[a-zA-Z0-9.-]+$/.test(host)||!user||!/^[a-zA-Z0-9_-]+$/.test(user)||!key||!account||!/^[a-zA-Z0-9_-]{1,128}$/.test(account))throw Error('EXPLICIT_CONTEXT_CONNECTION_REQUIRED');
 const db=req(root+'/src/lib/firebaseAdmin.ts').getInstitutionalAdminDb();
 const findings=await db.collection('pandillasWaFindings').where('kind','==','INTEGRANTE').limit(2001).get();
 if(findings.size>2000)throw Error('BACKFILL_FINDING_CAPACITY');
 const windows=new Map();
 for(const row of findings.docs)for(const source of row.data().sources??[]){
  if(!uuid(source.groupId)||!Number.isFinite(Date.parse(source.sourceSentAt)))throw Error('BACKFILL_INVALID_SOURCE');
  const time=Date.parse(source.sourceSentAt),from=new Date(time-300000).toISOString(),through=new Date(time+300000).toISOString();
  windows.set(source.groupId+'|'+from,`('${source.groupId}'::uuid,'${from}'::timestamptz,'${through}'::timestamptz)`);
 }
 if(!windows.size){console.log(JSON.stringify({status:'PASS',mode:apply?'APPLY':'DRY_RUN',findings:0,messages:0,canonicalWrites:0}));return;}
 const sql=`BEGIN READ ONLY; SET LOCAL statement_timeout='30s';
 WITH windows(group_id,from_at,through_at) AS (VALUES ${[...windows.values()].join(',')})
 SELECT json_build_object('id',m.id,'providerMessageId',m.provider_message_id,'groupId',m.group_id,'groupName',g.display_name,'groupRef',g.provider_group_id,'eventKind',m.event_kind,'sourceSentAt',m.source_sent_at,'receivedAt',m.observed_at,'ingestedAt',arrival.ingested_at,'rawSha256',encode(m.raw_sha256,'hex'),'text',m.original_text,'media',COALESCE((SELECT jsonb_agg(jsonb_build_object('assetId',a.id,'mimeType',a.mime_type,'state',a.state,'receivedAt',m.observed_at,'sourceSentAt',m.source_sent_at)) FROM wa_ingest.message_media mm JOIN wa_ingest.media_assets a ON a.account_id=mm.account_id AND a.id=mm.asset_id WHERE mm.account_id=m.account_id AND mm.message_id=m.id),'[]'::jsonb))
 FROM wa_ingest.raw_messages m JOIN wa_ingest.monitored_groups g ON g.account_id=m.account_id AND g.id=m.group_id
 JOIN LATERAL (SELECT min(b.committed_at) AS ingested_at FROM wa_ingest.batch_messages bm JOIN wa_ingest.ingest_batches b ON b.account_id=bm.account_id AND b.id=bm.batch_id WHERE bm.account_id=m.account_id AND bm.message_id=m.id) arrival ON true
 WHERE m.account_id='${account}' AND g.state<>'RETIRADO' AND EXISTS(SELECT 1 FROM windows w WHERE w.group_id=m.group_id AND m.source_sent_at BETWEEN w.from_at AND w.through_at)
 ORDER BY m.group_id,m.source_sent_at,m.id LIMIT 5001; COMMIT;`;
 const result=spawnSync('ssh',['-o','BatchMode=yes','-o','ConnectTimeout=15','-o','StrictHostKeyChecking=yes','-i',key,user+'@'+host,'sudo -n -u postgres psql -X -q -A -t --set=ON_ERROR_STOP=1 -d wa_ingestor_prod'],{input:sql,encoding:'utf8',timeout:60000,maxBuffer:64*1024*1024,windowsHide:true});
 if(result.status!==0)throw Error('BACKFILL_READ_ONLY_SOURCE_UNAVAILABLE');
 const sources=result.stdout.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line));
 if(sources.length>5000)throw Error('BACKFILL_MESSAGE_CAPACITY');
 const normalize=value=>new Date(value).toISOString();
 for(const source of sources){
  if(!uuid(source.id)||!uuid(source.groupId)||!/^[a-f0-9]{64}$/.test(source.rawSha256)||typeof source.text!=='string'||source.text.length>100000||!Array.isArray(source.media))throw Error('BACKFILL_SOURCE_INVALID');
  for(const field of ['sourceSentAt','receivedAt','ingestedAt'])source[field]=normalize(source[field]);
  source.media.forEach(media=>{if(!uuid(media.assetId))throw Error('BACKFILL_MEDIA_INVALID');media.receivedAt=normalize(media.receivedAt);media.sourceSentAt=normalize(media.sourceSentAt);});
 }
 // Validate the entire read before the first write. Existing immutable snapshots
 // are never replaced, even if a worker is processing the same message concurrently.
 const missing=[];
 for(let offset=0;offset<sources.length;offset+=100){
  const chunk=sources.slice(offset,offset+100),refs=chunk.map(source=>db.doc('pandillasWaMessageContext/'+source.groupId+'/messages/'+source.id)),existing=await db.getAll(...refs);
  existing.forEach((row,index)=>{if(row.exists&&row.data().rawSha256!==chunk[index].rawSha256)throw Error('BACKFILL_SOURCE_CONFLICT');if(!row.exists)missing.push({ref:refs[index],source:chunk[index]});});
 }
 let created=0;
 if(apply)for(let offset=0;offset<missing.length;offset+=100){const chunk=missing.slice(offset,offset+100),batch=db.batch();chunk.forEach(row=>batch.create(row.ref,row.source));await batch.commit();created+=chunk.length;}
 console.log(JSON.stringify({status:'PASS',at:new Date().toISOString(),mode:apply?'APPLY':'DRY_RUN',findings:findings.size,windows:windows.size,messages:sources.length,images:sources.reduce((sum,source)=>sum+source.media.length,0),existing:sources.length-missing.length,toCreate:missing.length,created,canonicalWrites:0,collectorWrites:0}));
})().catch(error=>{console.error(JSON.stringify({status:'FAIL',code:typeof error.code==='number'?error.code:undefined,message:/^(BACKFILL_|EXPLICIT_|FIREBASE_ADMIN_)[A-Z_]+$/.test(error.message)?error.message:'BACKFILL_DEPENDENCY_UNAVAILABLE'}));process.exitCode=1;}).finally(async()=>{await Promise.all(req('firebase-admin/app').getApps().map(app=>req('firebase-admin/app').deleteApp(app)));});
