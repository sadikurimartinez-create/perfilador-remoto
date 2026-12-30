const messages:Record<string,[string,string]>={
 REPORT_REVIEW_SNAPSHOT_LIMIT_EXCEEDED:['El respaldo privado de auditoría excede la capacidad de almacenamiento del informe. Los datos se conservan; se requiere revisar esta capacidad con la referencia indicada antes de reintentar.','institutional-report-downloads'],
 REPORT_REUSE_TIMEOUT:['Se agotó el tiempo para comprobar el informe guardado. El análisis y la clasificación se conservan; reintenta la emisión sin recapturar los módulos.','institutional-report-downloads'],
 CANONICAL_EXECUTIVE_CONTENT_INCOMPLETE:['La síntesis aceptada no cabe completa en los apartados esenciales del ejecutivo. Revisa dictamen, incertidumbre, interpretación y acciones; conserva esta edición y prepara una síntesis más breve en un nuevo ciclo.','canonical-intelligence-cycle'],
 CYCLE_ANALYSIS_ACCEPTANCE_REQUIRED:['Falta el análisis aceptado del ciclo vigente. Abre Revisión analítica, evalúa las fuentes y solicita la aceptación del supervisor; tus datos se conservan.','canonical-intelligence-cycle'],
 EXECUTIVE_MAP_ASSET_REQUIRED:['No se preparó el mapa ejecutivo limpio de esta geografía. Reintenta la preparación visual; no se sustituyó por un mapa con puntos de establecimientos.','institutional-report-downloads'],
 EXECUTIVE_EDITORIAL_PAGE_RANGE:['El ejecutivo no cumple la extensión de 8 a 12 páginas. Revisa la síntesis y la selección visual; el detalle completo se conserva en el anexo.','institutional-report-downloads'],
 NON_OPERATIONAL_PROSE:['El texto contiene una referencia académica incompatible con el informe operativo. Revisa la síntesis; conserva el sustento doctrinal en el respaldo interno.','perfilador-step-album'],
 TASKING_CONFIRMED_CURRENT_REQUIRED:['Confirma la planeación vigente. El objetivo o la geografía cambiaron, o el encargo aún no está confirmado.','report-readiness-hypothesis'],
 TASKING_NOT_CONFIRMED:['Revisa y confirma la planeación antes de preparar el informe.','report-readiness-hypothesis'],
 PROJECT_ACCESS_UNAUTHENTICATED:['La sesión terminó. Inicia sesión de nuevo; conserva tu captura antes de salir.','institutional-report-downloads'],
 INSTITUTIONAL_GEOGRAPHY_RECONFIRMATION_REQUIRED:['Confirma la geografía del expediente y sus imágenes rectoras.','report-readiness-geography'],
 DOCUMENT_CLASSIFICATION_REQUIRED:['Revisa y confirma la clasificación de acceso del documento antes de generar.','institutional-report-downloads'],
 DOCUMENT_IDENTITY_INVALID:['La identidad documental cambió. Revisa la clasificación y vuelve a preparar el informe.','institutional-report-downloads'],
 DOCUMENT_MODULE_CONFLICT:['La clasificación registrada no corresponde a este módulo. Prepara nuevamente la clasificación del informe.','institutional-report-downloads'],
 REPORT_DOCUMENT_ASSETS_UNAVAILABLE:['No se pudieron cargar los recursos de la plantilla del informe (fuentes o emblemas). La captura se conserva; se requiere revisar el despliegue con la referencia indicada.','institutional-report-downloads'],
 REPORT_VISUAL_COVERAGE_INCOMPLETE:['No se pudo incorporar una fotografía, gráfica o anexo original. Revisa los elementos indicados y su archivo guardado; no se descargó un informe incompleto.','perfilador-step-album'],
 CLASSIFICATION_INPUT_CHANGED:['Cambió la información utilizada para clasificar el documento. Repite la revisión de clasificación.','institutional-report-downloads'],
 CLASSIFICATION_DECISION_REQUIRED:['Falta confirmar la revisión de clasificación de este documento.','institutional-report-downloads'],
 MULTIMODAL_IMAGE_CHANGED:['Cambió una imagen utilizada por el análisis. Revisa las imágenes antes de preparar el informe.','perfilador-step-album'],
 SCINCE_DOCUMENT_HUMAN_REVIEW_REQUIRED:['Falta revisar e incorporar el resultado SCINCE.','perfilador-step-scince'],
 SCINCE_DOCUMENT_STALE_OR_RADIUS_CHANGED:['El resultado SCINCE corresponde a otra versión del área o radio. Actualiza y revisa ese barrido.','perfilador-step-scince'],
 SCINCE_DOCUMENT_REPORT_GEOGRAPHY_CHANGED:['La geografía del informe y la del resultado SCINCE no coinciden. Revisa el barrido SCINCE.','perfilador-step-scince'],
 CRIME_INCIDENCE_VISUAL_SNAPSHOT_NOT_ADMITTED:['El resultado de incidencia aún no está admitido para el informe. Revisa e integra esa consulta.','perfilador-step-incidence'],
 CRIME_INCIDENCE_VISUAL_GEOGRAPHY_MISMATCH:['La consulta de incidencia corresponde a otra geografía. Revisa su alcance antes de incorporarla.','perfilador-step-incidence'],
 REPORT_EXECUTIVE_CAPACITY_REQUIRES_REVIEW:['El ejecutivo excede el espacio permitido por su contrato. Debe revisarse la síntesis del informe; no se omitió información para descargarlo.','institutional-report-downloads'],
 P5_BLOCKED:['La revisión de coherencia del contenido encontró un bloqueo. Revisa el análisis y las evidencias utilizadas.','perfilador-step-album'],
};
export function reportFailurePresentation(code:string,status=0):{message:string;targetId:string}{
 const found=messages[code];if(found)return {message:found[0],targetId:found[1]};
 if(status===401)return {message:messages.PROJECT_ACCESS_UNAUTHENTICATED[0],targetId:'institutional-report-downloads'};
 if(/^(?:PROJECT_ACCESS_|TASKING_ACCESS_DENIED|INSTITUTIONAL_REPORT_ACCESS_DENIED|SCINCE_DOCUMENT_ACCESS_DENIED)/.test(code))return {message:'Tu cuenta no tiene autorización vigente para esta operación. Revisa el acceso al expediente; la captura se conserva.',targetId:'institutional-report-downloads'};
 if(/^SCINCE_/.test(code))return {message:'No se pudo preparar el contexto SCINCE del informe. Revisa el estado y la incorporación de esa fuente.',targetId:'perfilador-step-scince'};
 if(/^CRIME_INCIDENCE_|^SHARED_INCIDENCE_/.test(code))return {message:'No se pudo utilizar el resultado de incidencia. Revisa el estado, alcance e incorporación de esa consulta.',targetId:'perfilador-step-incidence'};
 if(/^REPORT_MODELS_/.test(code))return {message:'Falló la preparación del contenido del informe. Conserva la captura y usa la referencia de diagnóstico para revisar esta operación.',targetId:'institutional-report-downloads'};
 if(/PACKAGE_.*(?:STORAGE|HASHING|FINALIZATION)|REPORT_PACKAGE_PDF_FAILED/.test(code))return {message:'No se completó la generación o almacenamiento del documento. El expediente se conserva; reintenta la preparación.',targetId:'institutional-report-downloads'};
 return {message:'No se completó la preparación del informe. El expediente se conserva. Consulta la referencia de diagnóstico antes de reintentar.',targetId:'institutional-report-downloads'};
}
export function institutionalReportFailure(code:string,status=0,correlation?:string,fields?:unknown){
 const safeCode=/^[A-Z][A-Z0-9_]{0,100}$/.test(code)?code:'REPORT_BOUNDARY_DENIED',presentation=reportFailurePresentation(safeCode,status),reference=typeof correlation==='string'&&/^[a-f0-9-]{36}$/i.test(correlation)?correlation:null;
 const items=safeCode==='REPORT_VISUAL_COVERAGE_INCOMPLETE'&&Array.isArray(fields)?fields.filter(f=>f&&['photograph','chart','attachment'].includes(f.field)&&f.code==='ASSET_UNAVAILABLE'&&typeof f.itemId==='string'&&/^[A-Za-z0-9_%.:-]{1,240}$/.test(f.itemId)):[];
 const details=items.length?' Elementos: '+items.map(f=>({photograph:'Fotografía',chart:'Gráfica',attachment:'Anexo'}[f.field as 'photograph'|'chart'|'attachment'])+' '+f.itemId).join('; ')+'.':'';
 return Object.assign(Error(presentation.message+details+(reference?' Referencia: '+reference+'.':'')),{code:safeCode,targetId:items.length&&items.every(f=>f.field==='chart')?'institutional-report-downloads':presentation.targetId,correlationId:reference,fields:items});
}
