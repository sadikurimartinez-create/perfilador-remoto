import {AnalysisError} from './model';
/** Caller holds one repeatable-read transaction; keyset ordering matches the query exactly. */
export async function* readCorpusPages(client:{query:(sql:string,params:any[])=>Promise<{rows:any[]}>},sql:string,params:any[]){
 let afterSource:string|null=null,afterId:string|null=null;
 for(;;){const result=await client.query(sql,[...params,afterSource,afterId]);
  for(const row of result.rows)yield row;
  if(result.rows.length<5000)return;
  const last=result.rows.at(-1);if(!last||typeof last.source!=='string'||typeof last.id!=='string'||(afterSource===last.source&&afterId===last.id))throw new AnalysisError('CORPUS_ROW_INVALID',409);
  afterSource=last.source;afterId=last.id;
 }
}
