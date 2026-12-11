import 'server-only';
import { readSharedStatisticalCorpus } from '@/services/sharedStatisticalCorpusService';
import { AnalysisError, assertPlanReady, type AnalysisRecord } from './model';
import type { PreparedAnalysis } from './executionTypes';
import {readPandillasForAnalysis} from './pandillasSource';
import {reconcileSources} from './sourceReconciliation';
import {readFile} from './repository';
import {readPreparedAttachment} from './documentCache';
import {readWorkbookAnalysisSources} from './workbookSources';
import {mediaKind,isMiningWorkbook} from './filePolicy';
import {readMediaPreparedSource} from './mediaReadingCache';
import {isPagedDocument,readDocumentPreparedSource,documentReadingKey} from './documentReadingCache';
import {readPrivateMediaValue} from './mediaReadingCache';
export async function prepareAnalysisSources(owner:string,record:AnalysisRecord):Promise<PreparedAnalysis>{
  assertPlanReady(record.input);
  const {from,to}=record.input;if(!from||!to)throw new AnalysisError('DATA_PERIOD_REQUIRED');
  const prepared:PreparedAnalysis={schemaVersion:'INCIDENCE_INPUT_V1',sources:[],corpus:null,from,to};
  if(record.input.usePlatformCorpus){
    const shared=await readSharedStatisticalCorpus('INCIDENCIA',{from,to,datasetIds:record.input.datasetIds||[],geographicReference:record.input.geographicReference||''});
    prepared.corpus=shared.corpus;prepared.sources.push(...shared.sources);
  }
  if(record.input.usePandillas){const result=await readPandillasForAnalysis(owner,record.input);prepared.pandillas=result.reference;prepared.sources.push(...result.sources);}
  for(const a of record.input.attachments){
    try {
      if(mediaKind(a.file!.name,a.file!.mime)||['AUDIO','VIDEO'].includes(a.type)){prepared.sources.push(await readMediaPreparedSource(owner,record.id,a,from,to));continue;}
      if(isPagedDocument(a.file!.name,a.type)){prepared.sources.push(await readDocumentPreparedSource(owner,record.id,a,from,to));continue;}
      const file=await readFile(owner,record.id,a.id);
      prepared.sources.push(...(isMiningWorkbook(a.file!.name)?await readWorkbookAnalysisSources(a,file.content,from,to):[await readPreparedAttachment(owner,record.id,a,file.content,from,to)]));
      if(isMiningWorkbook(a.file!.name)&&await readPrivateMediaValue(owner,record.id,documentReadingKey(a)))prepared.sources.push(await readDocumentPreparedSource(owner,record.id,a,from,to));
    } catch(error) {
      if(error instanceof AnalysisError)error.attachmentId=a.id;
      throw error;
    }
  }
  return reconcileSources(prepared,record.input);
}
