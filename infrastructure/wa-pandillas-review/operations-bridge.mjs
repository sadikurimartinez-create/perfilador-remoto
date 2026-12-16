import {timingSafeEqual} from 'node:crypto';
import {signRequest} from '../wa5/server.mjs';
import {readJson,fail} from './common.mjs';
import {enqueueSweep} from '../wa2/scheduler.mjs';
import {transaction} from '../wa1/database.mjs';
import {canonical,sha} from '../wa1/crypto.mjs';
import {captureStatus} from '../wa2/capture-control.mjs';
import {pandillasFeed} from './pandillas-feed.mjs';

export const OPERATIONS_ROUTE='/v1/wa-operations/query';
export function operationsBridge({pool,keys,config,statusProvider=captureStatus}) {
  const nonces=new Map();
  return async req=>{
    if(req.method!=='POST')fail('METHOD_NOT_ALLOWED',405);
    const input=await readJson(req);
    const timestamp=req.headers['x-wa5-timestamp'],nonce=req.headers['x-wa5-nonce'],signature=req.headers['x-wa5-signature'];
    if(!config?.hmacSecret||!/^\d{13}$/.test(timestamp??'')||Math.abs(Date.now()-Number(timestamp))>300000||
      !/^[a-f0-9-]{36}$/.test(nonce??'')||!/^[a-f0-9]{64}$/.test(signature??''))fail('OPERATIONS_AUTHENTICATION_FAILED',401);
    // The client signs canonical JSON; route/domain separation prevents WA5 export replay.
    const expected=signRequest(config.hmacSecret,{route:OPERATIONS_ROUTE,accountId:config.accountId,requestedBy:config.requestedBy,timestamp,nonce,body:canonical(input)});
    if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(signature,'hex')))fail('OPERATIONS_AUTHENTICATION_FAILED',401);
    for(const [n,expiry] of nonces)if(expiry<Date.now())nonces.delete(n);
    if(nonces.has(nonce))fail('OPERATIONS_REPLAY',409);
    nonces.set(nonce,Date.now()+600000);
    const isFeed=['pandillas-feed','pandillas-feed-ack'].includes(input?.action);
    if(!input||Object.keys(input).some(k=>!(isFeed?['action','actorId','receipts','through','limit']:['action','groupIds','requestId','assetId','actorId']).includes(k))||
      !['list','sweep','media','pandillas-feed','pandillas-feed-ack'].includes(input.action)||typeof input.actorId!=='string'||!input.actorId||input.actorId.length>160)fail('INVALID_OPERATION',400);
    const account=config.accountId;
    if(isFeed)return pandillasFeed(pool,account,input);
    if(input.action==='media') {
      if(!/^[a-f0-9-]{36}$/.test(input.assetId??''))fail('INVALID_ASSET',400);
      const {rows:[m]}=await pool.query(`SELECT DISTINCT a.* FROM wa_ingest.media_assets a
        JOIN wa_ingest.message_media mm ON mm.account_id=a.account_id AND mm.asset_id=a.id
        JOIN wa_ingest.raw_messages r ON r.account_id=mm.account_id AND r.id=mm.message_id
        JOIN wa_ingest.monitored_groups g ON g.account_id=r.account_id AND g.id=r.group_id
        WHERE a.account_id=$1 AND a.id=$2 AND g.state<>'RETIRADO' AND g.handling_code<=5`,[account,input.assetId]);
      if(!m?.content_cipher)fail('MEDIA_NOT_AVAILABLE',404);
      if(!['image/jpeg','image/png','image/webp','image/gif'].includes(m.mime_type))fail('UNSUPPORTED_MEDIA',415);
      const bytes=keys.open('data',canonical(['MEDIA_V1',account,m.sha256.toString('hex')]),m.content_cipher);
      if(bytes.length!==Number(m.byte_length)||bytes.length>10485760||sha(bytes)!==m.sha256.toString('hex'))fail('MEDIA_INTEGRITY_FAILED',409);
      return {status:200,body:{mimeType:m.mime_type,data:bytes.toString('base64')}};
    }
    const groups=(await pool.query(`SELECT g.*,
      (SELECT count(*)::int FROM wa_ingest.raw_messages m WHERE m.account_id=g.account_id AND m.group_id=g.id AND m.original_text<>'') AS text_count,
      (SELECT count(*)::int FROM wa_ingest.message_media mm JOIN wa_ingest.raw_messages m ON m.account_id=mm.account_id AND m.id=mm.message_id WHERE m.account_id=g.account_id AND m.group_id=g.id) AS image_count,
      (SELECT max(m.observed_at) FROM wa_ingest.raw_messages m WHERE m.account_id=g.account_id AND m.group_id=g.id) AS last_received_at
      FROM wa_ingest.monitored_groups g WHERE account_id=$1 AND state<>'RETIRADO' ORDER BY g.created_at,g.id`,[account])).rows;
    if(input.groupIds!==undefined&&(!Array.isArray(input.groupIds)||input.groupIds.length>50||input.groupIds.some(id=>!groups.some(g=>g.id===id))))fail('GROUP_NOT_AUTHORIZED',403);
    const selected=input.groupIds??groups.map(g=>g.id);
    const stored=(await pool.query('SELECT state FROM wa_ingest.session_states WHERE account_id=$1',[account])).rows[0];
    const live=await statusProvider(account);
    const state={state:stored?.state??'NEEDS_PAIRING',connected:live.connected===true,errorCode:stored?.state==='NEEDS_PAIRING'?'WHATSAPP_PAIRING_REQUIRED':live.errorCode};
    let jobs=[];
    if(input.action==='sweep') {
      if(!/^[a-f0-9-]{36}$/.test(input.requestId??''))fail('REQUEST_ID_REQUIRED',400);
      if(!state.connected)fail(state.errorCode==='WHATSAPP_PAIRING_REQUIRED'?'WHATSAPP_PAIRING_REQUIRED':'WHATSAPP_CAPTURE_NOT_CONNECTED',503);
      jobs=await transaction(pool,async c=>{
        const locked=(await c.query("SELECT * FROM wa_ingest.monitored_groups WHERE account_id=$1 AND id=ANY($2::uuid[]) AND state='ACTIVE' ORDER BY id FOR UPDATE",[account,selected])).rows;
        const jobs=[];for(const g of locked)jobs.push({groupId:g.id,...await enqueueSweep(c,g,'PERFILADOR:'+input.actorId,input.requestId)});return jobs;
      });
    }
    const messages=(await pool.query(`SELECT m.id,m.group_id,m.original_text,m.source_sent_at,m.observed_at,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('assetId',a.id,'mimeType',a.mime_type,'state',a.state,'receivedAt',m.observed_at,'sourceSentAt',m.source_sent_at))
        FROM wa_ingest.message_media mm JOIN wa_ingest.media_assets a ON a.account_id=mm.account_id AND a.id=mm.asset_id WHERE mm.account_id=m.account_id AND mm.message_id=m.id),'[]'::jsonb) AS media
      FROM (SELECT raw.*,row_number() OVER(PARTITION BY group_id ORDER BY observed_at DESC,id DESC) AS position FROM wa_ingest.raw_messages raw WHERE account_id=$1 AND group_id=ANY($2::uuid[])) m WHERE m.position<=50
      ORDER BY m.observed_at DESC,m.id DESC LIMIT 2500`,[account,selected])).rows;
    if(input.action==='list') jobs=(await pool.query(`SELECT id AS "jobId",group_id AS "groupId",state,trigger_kind AS "triggerKind",last_error_code AS "errorCode",result_counts AS counts,scheduled_for AS "scheduledAt",finished_at AS "finishedAt"
      FROM (SELECT j.*,row_number() OVER(PARTITION BY group_id ORDER BY scheduled_for DESC,id DESC) AS position FROM wa_ingest.sweep_jobs j WHERE account_id=$1 AND group_id=ANY($2::uuid[])) recent WHERE position<=5 ORDER BY scheduled_for DESC,id DESC`,[account,selected])).rows;
    return {status:200,body:{ok:true,groups:groups.map(g=>({id:g.id,groupRef:g.provider_group_id,alias:g.display_name,
      status:g.state==='ACTIVE'?'ACTIVO':g.state==='PAUSED'?'PAUSADO':'ARCHIVADO',monitorHealth:g.state!=='ACTIVE'?'PAUSADO':state?.connected?'EN_LINEA':'BRECHA_ENLACE',
      sourceReliability:g.source_reliability,handlingCode:g.handling_code,scopeTags:g.scope_tags,municipioKey:null,colonia:null,captureText:true,captureImages:true,
      lastActivityAt:g.last_received_at,lastCheckedAt:new Date().toISOString(),indexedTextCount:g.text_count,indexedImageCount:g.image_count,pendingReviewCount:0,
      operationalNotes:'Catálogo operativo del servidor',createdAt:g.created_at,updatedAt:g.last_synced_at??g.created_at})),
      messages:messages.map(m=>({id:m.id,groupId:m.group_id,text:m.original_text,receivedAt:m.observed_at,sourceSentAt:m.source_sent_at,media:m.media})),jobs,session:state,timeZone:'America/Mexico_City'}};
  };
}
