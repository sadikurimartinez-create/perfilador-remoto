import {parseTerritoryReview,type TerritoryReviewView} from './pandillasReportTerritoryReviewClient';
import {assessTerritoryReview} from './pandillasTerritoryReviewAssessment';
/** Technical snapshot for review only. No decision, authority, or new permission. */
export function buildTerritoryDecisionDossier(input:TerritoryReviewView){
 const view=structuredClone(parseTerritoryReview(input,input.projectId,input.draftVersion));
 const assessment=assessTerritoryReview(view);
 const territories=view.gangs.flatMap(g=>(g.items??[]).map(item=>({gangId:g.gangId,gangName:g.gangName,referenceId:item.referenceId,referenceKind:item.kind,
  catalogStatus:item.status,storedReference:item.storedReference??null,storedDatasetVersionBound:item.storedDatasetVersionBound??null,
  proposedDatasetVersionId:item.proposedDatasetVersionId??null,
  candidate:item.value?{cvegeo:item.value.cvegeo,municipalityCode:item.value.municipalityCode,name:item.value.name,datasetVersionId:item.value.datasetVersionId,
   geometry:item.value.geometry,envelope:item.value.envelope,officialSourceCorrespondence:item.value.officialSourceCorrespondence,
    productionEligible:false as const,analysisEligibility:'BLOCKED' as const,
    baseCartographyAuthorization:item.value.baseCartographyAuthorization??null}:null,
  documentaryBasisVerification:'NOT_PERFORMED' as const,radiusConfigurationApproval:'NOT_VERIFIED' as const,
  institutionalDecision:'PENDING' as const})));
 const baseAuthorized=view.gangs.some(g=>g.items?.some(i=>i.value?.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'));
 const requiredDecisions=[
  baseAuthorized?'Conservar la autorización dcah-base-cartography-20261018-01 limitada a base cartográfica. No admite asociaciones, radios ni barridos.':'Acreditar la versión exacta del catálogo para el alcance propuesto; la coincidencia con el paquete oficial no equivale a admisión institucional.',
  'Revisar el fundamento documental de cada relación pandilla–colonia; el nombre y la cercanía no acreditan asociación ni control territorial.',
  'Resolver las referencias sin vínculo guardado a la versión exacta y las referencias excluidas, inválidas o inconsistentes.',
  'Revisar y aprobar la configuración versionada del centro y radio. El radio calculado es una propuesta técnica conservadora, no una configuración aprobada.',
  'Registrar una decisión verificable con responsable, alcance, referencias de evidencia y vigencia. No se presume aprobación de ADRs, admisión, análisis ni publicación.'
 ];
 return {schemaVersion:'PANDILLAS_TERRITORY_DECISION_DOSSIER_V1' as const,projectId:view.projectId,draftVersion:view.draftVersion,
  status:'TECHNICAL_SNAPSHOT_REQUIRES_INSTITUTIONAL_REVIEW' as const,productionEligible:false as const,canExecute:false as const,canIncludeInFinalReport:false as const,
  serverAuthority:false as const,masterWrites:0 as const,assessment,territories,requiredDecisions,
  limitations:['Snapshot de una consulta autorizada. No contiene una decisión ni sustituye su verificación vigente en servidor.',
   'Las geometrías completas y sus huecos se conservan. El círculo incluye zonas externas; no acredita presencia ni hechos.',
   'Fundamentos documentales y aprobación de radios no fueron comprobados por este visor. NOT_VERIFIED no significa que no existan.',
   'Este archivo contiene información contextual de pandillas y referencias territoriales; su descarga no autoriza compartirlo ni incorporarlo al informe final.']};
}
