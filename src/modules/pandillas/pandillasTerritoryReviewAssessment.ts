import type {TerritoryReviewView} from './pandillasReportTerritoryReviewClient';
export type TerritoryReviewNextStep='CORRECT_REFERENCES'|'DOCUMENT_ASSOCIATION'|'RESOLVE_CATALOG_ISSUES'|'REVIEW_VERSION_BINDING'|'REVIEW_INSTITUTIONAL_ADMISSION';
/** Describes review work only. No approval, mutation, or inference from gang/colony names. */
export function assessTerritoryReview(view:TerritoryReviewView){
 const gangs=view.gangs.map(g=>{
  const items=g.items??[],resolved=items.filter(i=>i.status==='CANDIDATE_RESOLVED');
  const unresolved=items.length-resolved.length;
  const unbound=items.filter(i=>i.storedDatasetVersionBound===false).length;
  const bindingUnknown=items.filter(i=>i.storedDatasetVersionBound===undefined).length;
  const nextSteps:TerritoryReviewNextStep[]=[];
  if(g.status==='INVALID_MASTER_REFERENCES')nextSteps.push('CORRECT_REFERENCES');
  else if(!items.length)nextSteps.push('DOCUMENT_ASSOCIATION');
  else{
   if(unresolved)nextSteps.push('RESOLVE_CATALOG_ISSUES');
   if(unbound||bindingUnknown)nextSteps.push('REVIEW_VERSION_BINDING');
   if(resolved.length)nextSteps.push('REVIEW_INSTITUTIONAL_ADMISSION');
  }
  return {gangId:g.gangId,gangName:g.gangName,references:items.length,resolved:resolved.length,unresolved,unbound,bindingUnknown,
   uniqueResolvedColonies:new Set(resolved.map(i=>i.value!.datasetVersionId+':'+i.value!.cvegeo)).size,
   nextSteps,canExecute:false as const,productionEligible:false as const};
 });
 return {gangs,gangCount:gangs.length,referenceCount:gangs.reduce((n,g)=>n+g.references,0),
  resolvedReferenceCount:gangs.reduce((n,g)=>n+g.resolved,0),unresolvedReferenceCount:gangs.reduce((n,g)=>n+g.unresolved,0),
  canExecute:false as const,productionEligible:false as const};
}
export const territoryReviewNextStepLabels:Record<TerritoryReviewNextStep,string>={
 CORRECT_REFERENCES:'Corregir la estructura de las referencias guardadas.',
 DOCUMENT_ASSOCIATION:'Documentar la asociación con una colonia mediante su identificador; el nombre por sí solo no la vincula.',
 RESOLVE_CATALOG_ISSUES:'Resolver las referencias no encontradas, excluidas o inconsistentes antes de usar su geometría.',
 REVIEW_VERSION_BINDING:'Revisar y documentar el vínculo con la versión exacta del catálogo. La propuesta no está guardada.',
 REVIEW_INSTITUTIONAL_ADMISSION:'Revisar el fundamento territorial y la admisión institucional. La coincidencia cartográfica no acredita presencia de la pandilla.',
};
