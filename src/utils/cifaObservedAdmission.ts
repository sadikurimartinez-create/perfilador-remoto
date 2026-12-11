import type {CifaSourceEnvelope} from './cifaAcquisition';

/** Partial collection coverage does not invalidate the observations actually received. */
export function canConfirmCifaObservedSource(source:CifaSourceEnvelope):boolean {
  return source.acquisitionMode==='OBSERVED'&&['ACQUIRED','PARTIAL'].includes(source.acquisitionStatus)&&
    source.semanticRole==='SOURCE_FACT'&&source.isSimulated===false&&source.applicable!==false&&
    Boolean(source.acquiredAt)&&source.resultCount>0;
}

export function isAdmissibleCifaRecordStatus(status:unknown,collectionStatus:string):boolean {
  return !status||status==='ACQUIRED'||(status==='PARTIAL'&&collectionStatus==='PARTIAL');
}
