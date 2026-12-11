import {reportContextId} from './pandillasReportDraftContract';
export function normalizedBaseMapLabel(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim().replace(/^(?:COLONIA|COL|FRACCIONAMIENTO|FRACC)\.?\s+/,'').replace(/\s+/g,' ');}
export interface BaseMapLink{
 schemaVersion:'PANDILLAS_BASE_MAP_LINK_V1'|'PANDILLAS_BASE_MAP_LINK_V2';gangId:string;custodyProjectId:string;cvegeo:string;municipalityCode:string;datasetVersionId:string;
 geometryFingerprint:string;sourcePackageSha256:string;sourceAuthorizationReference:string;confirmedColonyLabel:string;
 decisionReference:string;confirmedAt:string;confirmationChannel:'EXPLICIT_USER_CONFIRMATION_IN_TASK'|'AUTHENTICATED_APPLICATION_SELECTION';responsibleDeclared:{name:string;role:string};
 scope:'VISUALIZATION_ONLY';analysisAuthorized:false;sweepRadiiAuthorized:false;territorialControlClaim:false;
}
/** Separate visual reference; not a MASTER zone, operational admission, or permission. */
export function parseBaseMapLink(value:unknown,gangId:string,custody:string,labels:unknown):BaseMapLink{
 const v=value as BaseMapLink,fail=():never=>{throw Error('BASE_MAP_LINK_INVALID');};
 if(!v||Object.keys(v).sort().join()!=='analysisAuthorized,confirmationChannel,confirmedAt,confirmedColonyLabel,custodyProjectId,cvegeo,datasetVersionId,decisionReference,gangId,geometryFingerprint,municipalityCode,responsibleDeclared,schemaVersion,scope,sourceAuthorizationReference,sourcePackageSha256,sweepRadiiAuthorized,territorialControlClaim'
  ||!['PANDILLAS_BASE_MAP_LINK_V1','PANDILLAS_BASE_MAP_LINK_V2'].includes(v.schemaVersion)||v.gangId!==gangId||v.custodyProjectId!==custody||!reportContextId(gangId)||!reportContextId(custody)
  ||!/^01[0-9]{11}$/.test(v.cvegeo)||v.municipalityCode!==v.cvegeo.slice(2,5)
  ||['0100502450001','0100700010003'].includes(v.cvegeo)||v.datasetVersionId!=='dcah-2025-01-f97573fe50a0-eb0a67b6ece0'
  ||!/^[a-f0-9]{64}$/.test(v.geometryFingerprint)||v.sourcePackageSha256!=='f97573fe50a02254aa2ac781bfeba875ac6309cf4e89c4c1933e1a21e8b969a6'
  ||v.sourceAuthorizationReference!=='dcah-base-cartography-20261018-01'||!reportContextId(v.decisionReference)
  ||typeof v.confirmedAt!=='string'||!Number.isFinite(Date.parse(v.confirmedAt))||(v.schemaVersion==='PANDILLAS_BASE_MAP_LINK_V1'?v.confirmationChannel!=='EXPLICIT_USER_CONFIRMATION_IN_TASK':v.confirmationChannel!=='AUTHENTICATED_APPLICATION_SELECTION')
  ||!v.responsibleDeclared||typeof v.responsibleDeclared.name!=='string'||!v.responsibleDeclared.name.trim()||v.responsibleDeclared.name.length>160||(v.schemaVersion==='PANDILLAS_BASE_MAP_LINK_V1'?v.responsibleDeclared.role!=='Admin':!['Admin','Usuario'].includes(v.responsibleDeclared.role))
  ||v.scope!=='VISUALIZATION_ONLY'||v.analysisAuthorized!==false||v.sweepRadiiAuthorized!==false||v.territorialControlClaim!==false
  ||typeof v.confirmedColonyLabel!=='string'||!v.confirmedColonyLabel.trim()||v.confirmedColonyLabel.length>300
  ||!Array.isArray(labels)||!labels.some(label=>typeof label==='string'&&normalizedBaseMapLabel(label)===normalizedBaseMapLabel(v.confirmedColonyLabel)))return fail();
 return structuredClone(v);
}
