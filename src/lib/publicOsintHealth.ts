import 'server-only';
import {acquireRss} from './rssAcquisition';
import {getRegionalRSSFeeds} from './osintSources';
import {searchOverpass} from '@/utils/urbanProviders';
import {searchGdeltDocuments,searchGdeltContext,searchGdeltGeo,getProviderCollectionStatus} from '@/utils/cifaExpandedProviders';
import {classifyExternalFailure} from '@/utils/externalProviderError';
import {buildCifaRssScope} from './cifaRssScope';
import {searchGdeltNgrams,searchGdeltGkg} from './gdeltNativeFeeds';

type Result={source:string;status:string;records:number;durationMs:number;code?:string;httpStatus?:number;feeds?:unknown};
let cached:{expires:number;value:Promise<{checkedAt:string;scope:string;results:Result[]}>}|null=null;
/** Fixed public query. No credentials, article bodies, project data or evidence writes leave this probe. */
export async function probePublicOsint() {
  if(cached&&cached.expires>Date.now())return cached.value;
  const value=(async()=>{
    const checkedAt=new Date().toISOString();
    async function probe(source:string,run:()=>Promise<Omit<Result,'source'|'durationMs'>>):Promise<Result>{
      const started=Date.now();
      try{return {source,...await run(),durationMs:Date.now()-started};}
      catch(error){const f=classifyExternalFailure(error).failure;return {source,status:'FAILED',records:0,durationMs:Date.now()-started,code:f.technicalCode??f.reason,httpStatus:f.httpStatus};}
    }
    const results=await Promise.all([
      probe('RSS',async()=>{const scope=buildCifaRssScope('Aguascalientes','operativo OR balacera OR robo OR detención OR cartel');const r=await acquireRss(getRegionalRSSFeeds('Aguascalientes'),{maxAgeDays:30,locationTerms:scope.locationTerms,matchesQuery:scope.matchesQuery});return {
        status:r.status==='SUCCESS'?'ACQUIRED':r.status==='EMPTY'?'NO_DATA':r.status,records:r.articles.length,
        feeds:r.checks.map(f=>({id:f.sourceId,name:f.name,status:f.status,records:f.accepted,code:f.error})),
      };}),
      ...([['GDELT_DOC',searchGdeltDocuments],['GDELT_CONTEXT',searchGdeltContext],['GDELT_GEO',searchGdeltGeo]] as const).map(([source,run])=>probe(source,async()=>{
        const r=await run('Aguascalientes',5);return {status:getProviderCollectionStatus(r,r.length),records:r.length};
      })),
      ...([['GDELT_NGRAMS',searchGdeltNgrams],['GDELT_GKG',searchGdeltGkg]] as const).map(([source,run])=>probe(source,async()=>{const r=await run('Aguascalientes',{location:'Aguascalientes',limit:5,deadlineMs:30000});return {status:getProviderCollectionStatus(r,r.length),records:r.length};})),
      probe('OVERPASS',async()=>{const r=await searchOverpass(21.8818,-102.2915,500);return {status:r.length?'ACQUIRED':'NO_DATA',records:r.length};}),
    ]);
    return {checkedAt,scope:'PUBLIC_ACQUISITION_PROBE_AGUASCALIENTES_NOT_DOSSIER_EVIDENCE',results};
  })();
  cached={expires:Date.now()+300000,value};
  try{return await value;}catch(error){cached=null;throw error;}
}
