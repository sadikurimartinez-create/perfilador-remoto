import 'server-only';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {getInstitutionalAdminDb,getInstitutionalAdminBucket} from '@/lib/firebaseAdmin';
import {canonicalSemanticValue} from '@/utils/institutionalDocumentSemanticIntegrity';
import {cifaRequestedScope} from '@/utils/cifaSearchScope';
import {perfiladorInterestRadius} from '@/utils/perfiladorAnalysisArea';
import {canonicalArticleUrl,type RssArticle,type RssNativeArchive,type RssPublicationWindow,type RssSource} from '@/lib/rssAcquisition';
import type {OrderedInput} from '@/utils/perfiladorOrderedInputs';

const hash=(value:unknown)=>createHash('sha256').update(canonicalSemanticValue(value)).digest('hex');
const sha=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
const plain=(v:any)=>JSON.parse(JSON.stringify(v));
const uuid=(id:string)=>/^[a-f0-9-]{36}$/i.test(id);
const active=(p:any)=>p&&!p.deleted&&!p.lifecycleDeletionPending&&p.estado!=='ARCHIVADO'&&p.status!=='ARCHIVADO';
export function rssCaptureScope(project:any){return hash({scope:cifaRequestedScope(project),radius:perfiladorInterestRadius(project)});}

/** Private immutable native feed, including excluded or undated publications.
 * The public projection contains a receipt, never XML, credentials or a token. */
export async function archiveRssNativeFeed(projectId:string,runId:string,sourceIndex:number,input:{source:RssSource;xml:string;acquiredAt:string;sha256:string},bucket:any=getInstitutionalAdminBucket()):Promise<RssNativeArchive>{
  if(!uuid(projectId)||!uuid(runId)||!Number.isSafeInteger(sourceIndex)||sourceIndex<0||sha(input.xml)!==input.sha256)throw Error('RSS_ARCHIVE_BINDING_INVALID');
  const path=`projects/${projectId}/rss-native/${runId}/${sourceIndex}/${input.sha256}.xml.gz`,file=bucket.file(path);
  const bytes=Buffer.from(input.xml,'utf8');
  try{await file.save(gzipSync(bytes),{resumable:false,contentType:'application/gzip',preconditionOpts:{ifGenerationMatch:0},metadata:{cacheControl:'private,no-store',metadata:{projectId,runId,sha256:input.sha256,acquiredAt:input.acquiredAt}}});}
  catch(error:any){if(Number(error.code)!==412)throw Error('RSS_NATIVE_ARCHIVE_UNAVAILABLE');}
  const [metadata]=await file.getMetadata();
  if(metadata.metadata?.sha256!==input.sha256||metadata.metadata?.projectId!==projectId)throw Error('RSS_ARCHIVE_BINDING_INVALID');
  return {sourceId:input.source.id,feedUrl:input.source.url,sha256:input.sha256,bytes:bytes.length,storagePath:path,acquiredAt:metadata.metadata.acquiredAt};
}

type CaptureInput={acquisitionKind?:'CIFA_SWEEP'|'RSS_SOURCE_COLLECTION';projectId:string;runId:string;sourceIndex:number;project:any;query:string;publicationWindow:RssPublicationWindow;inputFingerprint:string;envelope:any};
export function prepareRssCapture(input:CaptureInput){
  if(!uuid(input.projectId)||!uuid(input.runId)||input.envelope?.sourceKey!=='rss_regional'||!Array.isArray(input.envelope.data))throw Error('RSS_CAPTURE_INVALID');
  const window=input.publicationWindow,coverage=input.envelope.providerMetadata?.nativeCoverage;
  if(!window.endExclusive||!Number.isFinite(Date.parse(window.from))||!Number.isFinite(Date.parse(window.to))||Date.parse(window.from)>=Date.parse(window.to)||coverage?.filterApplied!==true||coverage.from!==window.from||coverage.to!==window.to)throw Error('RSS_CAPTURE_PERIOD_MISMATCH');
  const articles=input.envelope.data.map((a:any)=>{
    const url=canonicalArticleUrl(a.link),at=Date.parse(a.publishedAt??'');
    if(!url||url!==(a.nativeSourceReference??a.sourceReference)||a.id!=='rss:'+sha(url)||!Number.isFinite(at)||at<Date.parse(window.from)||at>=Date.parse(window.to))throw Error('RSS_CAPTURE_RECORD_INVALID');
    // The native feed remains complete. This custody record retains every
    // acquired article, including its publisher observations and source dates.
    return plain({...a,sourceReference:url,sourceId:a.nativeSourceId??a.sourceId,acquiredAt:a.nativeAcquiredAt??a.acquiredAt}) as RssArticle;
  });
  const scopeFingerprint=rssCaptureScope(input.project),id=hash({projectId:input.projectId,runId:input.runId,index:input.sourceIndex,window,query:input.query});
  const pages:RssArticle[][]=[];let page:RssArticle[]=[],size=0;
  for(const article of articles){const n=Buffer.byteLength(JSON.stringify(article));if(n>180000)throw Error('RSS_CAPTURE_RECORD_CAPACITY');if(page.length&&size+n>180000){pages.push(page);page=[];size=0;}page.push(article);size+=n;}
  if(page.length)pages.push(page);
  const metadata=plain({schema:'PERFILADOR_RSS_CAPTURE_V1',id,projectId:input.projectId,runId:input.runId,sourceIndex:input.sourceIndex,scopeFingerprint,
    sourceRunCollection:input.acquisitionKind==='RSS_SOURCE_COLLECTION'?'rss_ingestion_runs':'cifa_sweeps',publicationWindow:window,query:input.query,inputFingerprint:input.inputFingerprint,acquiredAt:input.envelope.acquiredAt,
    count:articles.length,pageCount:pages.length,articleSha256:hash(articles),reviewStatus:'PENDING_REVIEW',metadata:input.envelope.providerMetadata,
    sourceReference:input.envelope.sourceReference,inventoryComplete:false});
  const headId=hash({scopeFingerprint,window,query:input.query});
  return {id,headId,metadata,pages};
}

/** All reads precede caller mutations. Invoke after the run-cursor CAS check. */
export async function stageRssCapture(tx:any,root:any,capture:ReturnType<typeof prepareRssCapture>){
  const ref=root.collection('rss_captures').doc(capture.id),head=root.collection('rss_capture_heads').doc(capture.headId);
  const [old,h]=await Promise.all([tx.get(ref),tx.get(head)]);
  if(old.exists&&old.data().articleSha256!==capture.metadata.articleSha256)throw Error('RSS_CAPTURE_BINDING_CHANGED');
  return ()=>{
    if(!old.exists){tx.create(ref,capture.metadata);capture.pages.forEach((articles,index)=>tx.create(ref.collection('pages').doc(String(index).padStart(6,'0')),{index,articles,sha256:hash(articles)}));}
    if(!h.exists||String(h.data().acquiredAt??'')<=String(capture.metadata.acquiredAt))tx.set(head,{schema:'PERFILADOR_RSS_CAPTURE_HEAD_V1',projectId:capture.metadata.projectId,captureId:capture.id,acquiredAt:capture.metadata.acquiredAt});
  };
}

export async function persistRssCapture(input:CaptureInput,db:any=getInstitutionalAdminDb()){
  const prepared=prepareRssCapture(input),root=db.doc('projects/'+input.projectId);
  await db.runTransaction(async(tx:any)=>{const p=(await tx.get(root)).data();if(!active(p)||rssCaptureScope(p)!==prepared.metadata.scopeFingerprint)throw Error('RSS_CAPTURE_SCOPE_CHANGED');const write=await stageRssCapture(tx,root,prepared);write();});
  return prepared.metadata;
}

/** Raw source candidates enter the documentary inventory as unreviewed press
 * references. They can become analytical evidence only through the existing
 * analyst selection, 4x4 evaluation and acceptance gates. */
export async function readCurrentRssInputs(projectId:string,project:any,publicationWindow:RssPublicationWindow|null,db:any=getInstitutionalAdminDb()){
  const root=db.doc('projects/'+projectId),heads=await root.collection('rss_capture_heads').get(),scope=rssCaptureScope(project);
  const unique=new Map<string,{article:RssArticle;captureRefs:string[];nativeArchives:RssNativeArchive[]}>(),exclusions:Array<{captureId:string;reason:string}>=[];
  for(const head of heads.docs){const h=head.data();if(h.schema!=='PERFILADOR_RSS_CAPTURE_HEAD_V1'||h.projectId!==projectId||!/^[a-f0-9]{64}$/.test(h.captureId))throw Error('RSS_CAPTURE_HEAD_INVALID');
    const ref=root.collection('rss_captures').doc(h.captureId),c=(await ref.get()).data();
    if(!c||c.schema!=='PERFILADOR_RSS_CAPTURE_V1'||c.projectId!==projectId)throw Error('RSS_CAPTURE_BINDING_INVALID');
    if(c.scopeFingerprint!==scope||!publicationWindow||c.publicationWindow.from!==publicationWindow.from||c.publicationWindow.to!==publicationWindow.to){exclusions.push({captureId:c.id,reason:'SCOPE_OR_PERIOD_CHANGED'});continue;}
    const docs=await ref.collection('pages').get(),pages=docs.docs.sort((a:any,b:any)=>a.id.localeCompare(b.id)).map((d:any)=>d.data());
    if(pages.length!==c.pageCount||pages.some((p:any,index:number)=>p.index!==index||hash(p.articles)!==p.sha256))throw Error('RSS_CAPTURE_INTEGRITY_FAILED');
    const articles=pages.flatMap((p:any)=>p.articles);if(articles.length!==c.count||hash(articles)!==c.articleSha256)throw Error('RSS_CAPTURE_INTEGRITY_FAILED');
    for(const article of articles){const prior=unique.get(article.id),reference=ref.path;
      const feeds=new Set([article.feedUrl,...(article.observations??[]).map((o:any)=>o.feedUrl)]),archives=(c.metadata?.nativeArchives??[]).filter((a:any)=>feeds.has(a.feedUrl));
      if(!prior)unique.set(article.id,{article,captureRefs:[reference],nativeArchives:archives});
      else{prior.captureRefs.push(reference);prior.nativeArchives.push(...archives);if(article.acquiredAt>prior.article.acquiredAt)prior.article=article;}
    }
  }
  const records:OrderedInput[]=[...unique.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([id,row])=>{
    const a=row.article;
    const value={schema:'PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1',id,sourceType:a.sourceKind==='FORUM'?'RSS_FORUM_UNVERIFIED_CONTEXT':'RSS_PRESS_UNVERIFIED_REPORT',
      title:a.title,description:a.description,source:a.source,sourceReference:a.sourceReference,publishedAt:a.publishedAt,acquiredAt:a.acquiredAt,
      publicationDateBasis:'PUBLISHER_SUPPLIED_PUBLICATION_TIME_NOT_EVENT_TIME',spatialStatus:a.spatialStatus,eventLocation:null,query:(a as any).query??null,
      nativeCaptureRefs:[...new Set(row.captureRefs)].sort(),nativeArchiveRefs:[...new Set(row.nativeArchives.map(a=>a.storagePath))].sort(),
      excerptTruncated:a.excerptTruncated??false,reviewStatus:'PENDING_REVIEW',isSimulated:false};
    const content=JSON.stringify(value);if(content.length>18000)throw Error('RSS_DOCUMENTARY_REFERENCE_CAPACITY');
    return {id:'cifa:rss:'+id,step:'cifa',path:'rssArticles/'+id,kind:'PERSISTED_SOURCE',content};
  });
  return {records,exclusions,status:records.length?'PENDING_HUMAN_EVALUATION':heads.docs.length?'NO_CURRENT_RSS_CANDIDATES':'NOT_EXECUTED'};
}

/** Preserve the native source view used by a selected documentary reference.
 * This adds custody, not an evaluation or a human acceptance. */
export function rssAnalyticalBacking(records:OrderedInput[],selectedNativeRefs:Set<string>){
  const rss=records.filter(r=>r.kind==='PERSISTED_SOURCE'&&selectedNativeRefs.has(r.id)).flatMap(r=>{
    try{const value=JSON.parse(r.content);return value.schema==='PERFILADOR_RSS_DOCUMENTARY_REFERENCE_V1'?[{id:r.id,content:value}]:[];}catch{return [];}
  });
  return rss.length?{schema:'RSS_CUSTODIAL_BACKING_V1',records:rss,reviewDecisionCreated:false}:undefined;
}

/** Report source authorization and cycle freshness are checked by the caller.
 * Original feeds are included in the technical backing, never in the AI prompt
 * or the operational body. Hashes bind them to the accepted source references. */
export async function hydrateRssAnalyticalBacking(projectId:string,backing:any,bucket?:any){
  if(backing?.schema!=='RSS_CUSTODIAL_BACKING_V1')return backing;
  bucket??=getInstitutionalAdminBucket();
  const paths=[...new Set<string>((backing.records??[]).flatMap((r:any)=>r.content.nativeArchiveRefs??[]))];
  const nativeFeeds=[];
  for(const path of paths){
    const match=/^projects\/([a-f0-9-]{36})\/rss-native\/([a-f0-9-]{36})\/(\d+)\/([a-f0-9]{64})\.xml\.gz$/.exec(path);
    if(!match||match[1]!==projectId)throw Error('RSS_BACKING_SCOPE_INVALID');
    const [metadata]=await bucket.file(path).getMetadata();
    if(metadata.metadata?.projectId!==projectId||metadata.metadata?.sha256!==match[4]||Number(metadata.size)>5*1024*1024)throw Error('RSS_BACKING_INTEGRITY_FAILED');
    const [bytes]=await bucket.file(path,{generation:metadata.generation}).download(),xml=gunzipSync(bytes,{maxOutputLength:4*1024*1024}).toString('utf8');
    if(sha(xml)!==match[4])throw Error('RSS_BACKING_INTEGRITY_FAILED');
    nativeFeeds.push({storagePath:path,sha256:match[4],acquiredAt:metadata.metadata.acquiredAt,xml});
  }
  return {...backing,nativeFeeds,nativeFeedCount:nativeFeeds.length};
}
