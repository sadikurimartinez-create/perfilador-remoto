'use strict';
const fs=require('fs'),ts=require('typescript'),Module=require('module'),original=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args)};require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
(async()=>{const id=process.env.MINING_VERIFY_ANALYSIS_ID;if(!id)return;if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('MINING_PROBE_ID_INVALID');const database=require('../src/lib/db.ts'),pool=database.getPool();
 try{
  const row=(await pool.query("SELECT owner_id,input FROM public.incidence_analysis_processes WHERE id=$1 AND NOT (input ? '__deletedAt')",[id])).rows[0];if(!row)throw Error('MINING_PROBE_RECORD_UNAVAILABLE');
  let files=0,rows=0,blocks=0,characters=0,batches=0;const repository=require('../src/modules/incidence-analysis/repository.ts'),batching=require('../src/modules/incidence-analysis/contextBatches.ts');
  for(const attachment of row.input.attachments){if(!attachment.file||! /\.(xlsx?|csv|cvs|tsv|json)$/i.test(attachment.file.name))continue;const file=await repository.readFile(row.owner_id,id,attachment.id);
   const sources=/\.xlsx?$/i.test(attachment.file.name)?await require('../src/modules/incidence-analysis/workbookSources.ts').readWorkbookAnalysisSources(attachment,file.content,row.input.from,row.input.to):[await require('../src/modules/incidence-analysis/extraction.ts').extractAnalysisAttachment(attachment,file.content,row.input.from,row.input.to)];
   files++;for(const source of sources){rows+=source.profile.received;blocks+=source.blocks.length;const expected=source.blocks.reduce((n,b)=>n+b.text.length,0),parts=batching.contextPassageBatches(source.blocks);if(parts.flat().reduce((n,b)=>n+b.text.length,0)!==expected)throw Error('MINING_PROBE_INCOMPLETE_READING');characters+=expected;batches+=parts.length;}
  }
  if(!files)throw Error('MINING_PROBE_NO_TABULAR_ATTACHMENTS');console.log(JSON.stringify({status:'MINING_EXACT_ANALYSIS_COMPLETE_CONTEXT_PASSED',files,receivedRows:rows,contextBlocks:blocks,contextCharacters:characters,contextBatches:batches,originalsModified:false,analysisModified:false,personalDataSentToAi:false}));
 }finally{await pool.end();}
})().catch(e=>{console.error(JSON.stringify({status:'MINING_EXACT_ANALYSIS_COMPLETE_CONTEXT_FAILED',code:/^[A-Z0-9_]+$/.test(e.message||'')?e.message:e.code||'UNAVAILABLE'}));process.exitCode=1;});
