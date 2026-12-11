import 'server-only';
import { randomUUID, createHash } from 'crypto';
import { isDeepStrictEqual } from 'util';
import type { PoolClient } from 'pg';
import { getPool } from '@/lib/db';
import { AnalysisError, emptyAnalysisInput, parseAnalysisInput, type AnalysisRecord, type AnalysisPlan } from './model';
import type {ExecutionSpec,PreparedAnalysis} from './executionTypes';
import {DATABASE_FILE_ROW_LIMIT,FILE_CHUNK_SIZE,FILE_MANIFEST_MIME,FILE_PART_MIME,fileChunkKey,parseFileManifest,type FileManifest} from './fileStorage';
import {analysisFingerprint} from './fingerprint';
import {MINING_MAX_FILE_BYTES,validMiningFileName,publicMiningMime} from './filePolicy';
import {CLOUD_FILE_MIME,parseCloudFileManifest,verifiedCloudObject,type CloudFileManifest} from './cloudFileStorage';

const columns = `id,registration,revision,input_revision AS "inputRevision",input,plans,status,
  created_at AS "createdAt",updated_at AS "updatedAt"`;
const validId = (id: string) => { if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) throw new AnalysisError('NOT_FOUND', 404); };
const normalize = (r: AnalysisRecord): AnalysisRecord => ({ ...r,
  createdAt: new Date(r.createdAt).toISOString(), updatedAt: new Date(r.updatedAt).toISOString() });

export async function listAnalyses(owner: string, search = '') {
  if (search.length > 200) throw new AnalysisError('INVALID_INPUT');
  return (await getPool().query(`SELECT id,registration,status,updated_at AS "updatedAt", input->>'objective' AS objective
    FROM public.incidence_analysis_processes WHERE owner_id=$1 AND NOT (input ? '__deletedAt')
    AND ($2::text='' OR registration ILIKE '%'||$2||'%' OR input->>'objective' ILIKE '%'||$2||'%')
    ORDER BY updated_at DESC LIMIT 100`, [owner, search.trim()])).rows;
}
export async function createAnalysis(owner: string): Promise<AnalysisRecord> {
  const id = randomUUID();
  const registration = `INC-${new Date().getUTCFullYear()}-${id.toUpperCase()}`;
  const result = await getPool().query(`WITH created AS (
    INSERT INTO public.incidence_analysis_processes(id,owner_id,registration,input)
    VALUES ($1,$2,$3,$4::jsonb) RETURNING ${columns}
  ), archived AS (
    INSERT INTO public.incidence_analysis_revisions(analysis_id,revision,input_revision,input,status)
    SELECT id,revision,"inputRevision",input,status FROM created
  ) SELECT * FROM created`, [id, owner, registration, JSON.stringify(emptyAnalysisInput())]);
  return normalize(result.rows[0]);
}
export async function readAnalysis(owner: string, id: string, client: Pick<PoolClient, 'query'> = getPool()): Promise<AnalysisRecord> {
  validId(id);
  const r = await client.query(`SELECT ${columns} FROM public.incidence_analysis_processes WHERE id=$1 AND owner_id=$2 AND NOT (input ? '__deletedAt')`, [id, owner]);
  if (!r.rows.length) throw new AnalysisError('NOT_FOUND', 404);
  return normalize(r.rows[0]);
}
export async function changeAnalysis(owner: string, id: string, revision: number,
  mutate: (record: AnalysisRecord, client: PoolClient) => Promise<AnalysisRecord>): Promise<AnalysisRecord> {
  validId(id);
  if (!Number.isSafeInteger(revision) || revision < 1) throw new AnalysisError('INVALID_REVISION');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL statement_timeout=10000');
    await client.query('SELECT id FROM public.incidence_analysis_processes WHERE id=$1 AND owner_id=$2 FOR UPDATE', [id, owner]);
    const record = await readAnalysis(owner, id, client);
    if (record.revision !== revision) throw new AnalysisError('REVISION_CONFLICT', 409);
    const next = await mutate(record, client);
    const r = await client.query(`UPDATE public.incidence_analysis_processes SET input=$3::jsonb, plans=$4::jsonb,
      status=$5,input_revision=$6,revision=revision+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING ${columns}`,
    [id, owner, JSON.stringify(next.input), JSON.stringify(next.plans), next.status, next.inputRevision]);
    const stored = normalize(r.rows[0]);
    await client.query(`INSERT INTO public.incidence_analysis_revisions(analysis_id,revision,input_revision,input,status)
      VALUES ($1,$2,$3,$4::jsonb,$5)`, [id, stored.revision, stored.inputRevision, JSON.stringify(stored.input), stored.status]);
    await client.query('COMMIT');
    return stored;
  } catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}
/** Removes the owner's analysis from all application access while retaining its audit history. */
export async function deleteAnalysis(owner:string,id:string,revision:number){
  await changeAnalysis(owner,id,revision,async(record,client)=>{
    const running=await client.query("SELECT id FROM public.incidence_analysis_runs WHERE analysis_id=$1 AND status='RUNNING' AND lease_until>now() LIMIT 1",[id]);
    if(running.rows.length)throw new AnalysisError('RUN_BUSY',409);
    return {...record,input:{...record.input,__deletedAt:new Date().toISOString()}};
  });
}
export async function saveInput(owner: string, id: string, revision: number, value: unknown) {
  const input = parseAnalysisInput(value);
  return changeAnalysis(owner, id, revision, async (record, client) => {
    const files = await client.query(`SELECT attachment_id AS id,name,mime,sha256,octet_length(content) AS size,CASE WHEN mime=ANY($2::text[]) THEN content END AS manifest
      FROM public.incidence_analysis_files WHERE analysis_id=$1`, [id,[FILE_MANIFEST_MIME,CLOUD_FILE_MIME]]);
    input.attachments = input.attachments.map(a => {
      const currentHash = record.input.attachments.find(x => x.id === a.id)?.file?.sha256;
      const file = files.rows.find(f => f.id === a.id && f.sha256 === currentHash);
      const manifest=file?.mime===FILE_MANIFEST_MIME?parseFileManifest(file.manifest,file.sha256,a.id):file?.mime===CLOUD_FILE_MIME?parseCloudFileManifest(file.manifest,id,a.id,file.sha256):null;
      return file ? { ...a, file: { name: file.name, mime: manifest?.mime||file.mime, sha256: file.sha256, size: manifest?.size||file.size } } : a;
    });
    // PostgreSQL jsonb changes object key ordering; compare content, not serialization order.
    const changed = !isDeepStrictEqual(input, record.input);
    return { ...record, input, inputRevision: record.inputRevision + (changed ? 1 : 0), status: changed ? 'DRAFT' : record.status };
  });
}
export async function storeFile(owner: string, id: string, revision: number, attachmentId: string, file: File) {
  if (!file.size || file.size > MINING_MAX_FILE_BYTES) throw new AnalysisError('FILE_SIZE_LIMIT');
  if (!validMiningFileName(file.name)) throw new AnalysisError('FILE_TYPE_UNSUPPORTED');
  const content = Buffer.from(await file.arrayBuffer());
  const metadata = { name: file.name.slice(0, 240), mime: publicMiningMime(file.type), size: content.length,
    sha256: createHash('sha256').update(content).digest('hex') };
  return changeAnalysis(owner, id, revision, async (record, client) => {
    if (!record.input.attachments.some(a => a.id === attachmentId)) throw new AnalysisError('NOT_FOUND', 404);

    let storedContent=content,storedMime=metadata.mime;
    if(content.length>DATABASE_FILE_ROW_LIMIT){
      const manifest:FileManifest={version:'MINING_FILE_CHUNKS_V1',size:content.length,mime:metadata.mime,parts:[]};
      const count=Math.ceil(content.length/FILE_CHUNK_SIZE);
      for(let index=0;index<count;index++){
        const bytes=content.subarray(index*FILE_CHUNK_SIZE,Math.min(content.length,(index+1)*FILE_CHUNK_SIZE)),sha256=createHash('sha256').update(bytes).digest('hex'),partId=fileChunkKey(attachmentId,metadata.sha256,index);
        await client.query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[id,partId,'MINING_UPLOAD_CHUNK:'+metadata.sha256+':'+index+':'+count,FILE_PART_MIME,sha256,bytes]);
        manifest.parts.push({id:partId,sha256,size:bytes.length});
      }
      storedContent=Buffer.from(JSON.stringify(manifest),'utf8');storedMime=FILE_MANIFEST_MIME;
    }
    await client.query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[id,attachmentId,metadata.name,storedMime,metadata.sha256,storedContent]);
    return { ...record, status: 'DRAFT', inputRevision: record.inputRevision + 1,
      input: { ...record.input, attachments: record.input.attachments.map(a => a.id === attachmentId ? { ...a, file: metadata } : a) } };
  });
}
export async function readFile(owner: string, id: string, attachmentId: string) {
  const record = await readAnalysis(owner, id);
  const attachment = record.input.attachments.find(a => a.id === attachmentId);
  if (!attachment?.file) throw new AnalysisError('NOT_FOUND', 404);
  const result = await getPool().query(`SELECT name,mime,sha256,content FROM public.incidence_analysis_files
    WHERE analysis_id=$1 AND attachment_id=$2 AND sha256=$3`, [id, attachmentId, attachment.file.sha256]);
  const file = result.rows[0] as {name: string; mime?:string; sha256: string; content: Buffer} | undefined;
  if (!file) throw new AnalysisError('NOT_FOUND', 404);
  if(file.mime===CLOUD_FILE_MIME){const manifest=parseCloudFileManifest(file.content,id,attachmentId,file.sha256);if(manifest.size>128*1024*1024)throw new AnalysisError('FILE_STREAM_READER_REQUIRED',409);const {object}=await verifiedCloudObject(manifest);file.content=(await object.download({validation:'crc32c'}))[0];file.mime=manifest.mime;}
  if(file.mime===FILE_MANIFEST_MIME){
    const manifest=parseFileManifest(file.content,file.sha256,attachmentId),parts=await getPool().query('SELECT f.attachment_id,f.sha256,f.content FROM public.incidence_analysis_files f JOIN unnest($2::text[],$3::text[]) AS p(id,sha256) ON f.attachment_id=p.id AND f.sha256=p.sha256 WHERE f.analysis_id=$1 AND f.mime=$4',[id,manifest.parts.map(p=>p.id),manifest.parts.map(p=>p.sha256),FILE_PART_MIME]);
    if(parts.rows.length!==manifest.parts.length)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);
    const ordered=manifest.parts.map(part=>{const stored=parts.rows.find(p=>p.attachment_id===part.id&&p.sha256===part.sha256);if(!stored||stored.content.length!==part.size||createHash('sha256').update(stored.content).digest('hex')!==part.sha256)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);return stored.content as Buffer;});
    file.content=Buffer.concat(ordered);file.mime=manifest.mime;
    if(file.content.length!==manifest.size)throw new AnalysisError('FILE_INTEGRITY_FAILED',409);
  }
  if (createHash('sha256').update(file.content).digest('hex') !== file.sha256) throw new AnalysisError('FILE_INTEGRITY_FAILED', 409);
  return file;
}
export async function attachCloudFile(owner:string,id:string,revision:number,attachmentId:string,name:string,manifest:CloudFileManifest){
 return changeAnalysis(owner,id,revision,async(record,client)=>{if(!record.input.attachments.some(a=>a.id===attachmentId))throw new AnalysisError('NOT_FOUND',404);const metadata={name,size:manifest.size,mime:manifest.mime,sha256:manifest.sha256};await client.query('INSERT INTO public.incidence_analysis_files(analysis_id,attachment_id,name,mime,sha256,content) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(analysis_id,attachment_id,sha256) DO NOTHING',[id,attachmentId,name,CLOUD_FILE_MIME,manifest.sha256,Buffer.from(JSON.stringify(manifest))]);return {...record,status:'DRAFT',inputRevision:record.inputRevision+1,input:{...record.input,attachments:record.input.attachments.map(a=>a.id===attachmentId?{...a,file:metadata}:a)}};});
}
export async function readFileDescriptor(owner:string,id:string,attachmentId:string){
 const record=await readAnalysis(owner,id),attachment=record.input.attachments.find(a=>a.id===attachmentId);if(!attachment?.file)throw new AnalysisError('NOT_FOUND',404);
 const result=await getPool().query('SELECT name,mime,sha256,content FROM public.incidence_analysis_files WHERE analysis_id=$1 AND attachment_id=$2 AND sha256=$3',[id,attachmentId,attachment.file.sha256]),file=result.rows[0];if(!file)throw new AnalysisError('NOT_FOUND',404);
 return {metadata:attachment.file,cloud:file.mime===CLOUD_FILE_MIME?parseCloudFileManifest(file.content,id,attachmentId,file.sha256):null};
}
export async function appendPlan(owner: string, record: AnalysisRecord, text: string, feedback: string, model: string, execution?:{prepared:PreparedAnalysis;spec:ExecutionSpec;generationAttempts?:number}) {
  return changeAnalysis(owner, record.id, record.revision, async (current,client) => {
    const snapshotId=execution?randomUUID():null,snapshotSha256=execution?analysisFingerprint(execution.prepared):null;
    if(execution)await client.query(`INSERT INTO public.incidence_analysis_inputs(id,analysis_id,input_revision,sha256,payload)
      VALUES ($1,$2,$3,$4,$5::jsonb)`,[snapshotId,current.id,current.inputRevision,snapshotSha256,JSON.stringify(execution.prepared)]);
    const plan: AnalysisPlan = { id: randomUUID(), version: current.plans.length + 1, inputRevision: current.inputRevision,
      text, feedback, model, createdAt: new Date().toISOString(), validatedAt: null,
      ...(execution?{snapshotId:snapshotId!,snapshotSha256:snapshotSha256!,execution:execution.spec,...(execution.prepared.preparationVersion?{preparationVersion:execution.prepared.preparationVersion}:{}),...(execution.generationAttempts?{generationAttempts:execution.generationAttempts}:{})}:{}) };
    return { ...current, status: 'REVIEW', plans: [...current.plans, plan] };
  });
}
export async function readPreparedSnapshot(owner:string,analysisId:string,snapshotId:string,expectedHash:string):Promise<PreparedAnalysis>{
  await readAnalysis(owner,analysisId);
  const result=await getPool().query('SELECT payload,sha256 FROM public.incidence_analysis_inputs WHERE id=$1 AND analysis_id=$2',[snapshotId,analysisId]);
  const row=result.rows[0];
  if(!row||row.sha256!==expectedHash||analysisFingerprint(row.payload)!==expectedHash)throw new AnalysisError('SNAPSHOT_INTEGRITY_FAILED',409);
  return row.payload;
}
