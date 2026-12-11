export const CONTEXT_INDICATORS=['POBTOT','POBFEM','POBMAS','P_0A2','P_3A5','P_6A11','P_12A14','P_15A17','P_18YMAS','VIVTOT','TVIVHAB','VIVPAR_HAB'] as const;
export interface SocioeconomicContextView {schemaVersion:'PANDILLAS_SOCIOECONOMIC_CONTEXT_V1';id:string;reportId:string;folio:string;sha256:string;
 renderedText:string;coveredIndicators:string[];referenceYear:2020;status:'READY';reviewStatus:'PENDING_REVIEW';}
export function requestedScinceCodes(instruction:string):string[]{
 return [...new Set(instruction.match(/\b[A-Z][A-Z0-9_]{2,30}\b/g)??[])];
}
export function scinceContextWarning(instruction:string,covered:readonly string[]):string|null{
 const codes=requestedScinceCodes(instruction);
 if(!codes.length)return 'El contexto socioeconómico ya se generó y se utilizará en los análisis del informe. Para otro barrido SCINCE, indique códigos de indicadores específicos que no estén incluidos.';
 if(codes.some(code=>covered.includes(code)))return 'Esa información ya se generó en el contexto y se utilizará en los análisis del informe final. Quite los indicadores repetidos de la solicitud.';
 return null;
}
