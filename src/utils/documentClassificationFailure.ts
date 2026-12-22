import {REPORT_MODELS_BOUNDARY_CODES} from './institutionalGenerationModels';
import {REPORT_DOCUMENT_MODEL_BOUNDARY_CODES} from './executiveGeointReportDocumentModel';
import {reportFailurePresentation} from './institutionalReportFailure';
import {safeDocumentSemanticDiagnostic} from './institutionalDocumentSemanticIntegrity';

/** Fixed diagnostic codes only; source prose, identifiers and stacks never cross this boundary. */
export function classificationPreparationFailure(error:unknown,correlationId:string){
 const chain:Error[]=[];let current=error;
 while(current instanceof Error&&chain.length<5){chain.push(current);current=(current as Error&{cause?:unknown}).cause;}
 const model=chain.find(e=>REPORT_MODELS_BOUNDARY_CODES.includes((e as any).boundaryCode));
 if(!model)return null;
 const document=chain.find(e=>REPORT_DOCUMENT_MODEL_BOUNDARY_CODES.includes((e as any).boundaryCode));
 const known=['P5_BLOCKED','SCINCE_COMPACT_REPORT_REJECTED','SCINCE_DOCUMENT_HUMAN_REVIEW_REQUIRED','SCINCE_DOCUMENT_STALE_OR_RADIUS_CHANGED','CRIME_INCIDENCE_VISUAL_SNAPSHOT_NOT_ADMITTED','CRIME_INCIDENCE_VISUAL_GEOGRAPHY_MISMATCH'];
 const original=chain.at(-1)!,prefix=original.message.split(':')[0],code=known.includes(prefix)?prefix:(document as any)?.boundaryCode??(model as any).boundaryCode;
 const presentation=reportFailurePresentation(code),rules=safeDocumentSemanticDiagnostic(original);
 const message=rules?.split(',').includes('VISUAL_CITATION_UNRESOLVED')?'Una referencia a una fotografía, gráfica o captura no coincide con un visual incorporado. Revisa la imagen y sus vínculos en Álbum fotográfico.':presentation.message;
 return {phase:'PREPARATION' as const,code,targetId:presentation.targetId,error:message+' No se inició la solicitud de IA. Referencia: '+correlationId+'.',correlationId,
  diagnostic:{modelStage:(model as any).boundaryCode,documentStage:(document as any)?.boundaryCode??null,...(rules?{rules}:{})}};
}
