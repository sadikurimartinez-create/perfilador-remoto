import {projectUrbanEnvironment2020} from './inegiUrbanEnvironment2020Projection';
import type {ScinceDocumentContext} from './scinceDocumentContext';
export function scinceUrbanEnvironment(context?:ScinceDocumentContext){
 if(context?.publicationStatus!=='PUBLISHABLE'||context.territorialFreshness!=='CURRENT'||context.snapshot.multiunit?.humanReviewStatus!=='INCORPORATED'||!Array.isArray(context.snapshot.multiunit.unitDetails))return null;
 const result=projectUrbanEnvironment2020(context.snapshot.multiunit.unitDetails);
 return result.view.status==='READY'?result.view.data:null;
}
export function scinceUrbanEnvironmentTables(context?:ScinceDocumentContext){const data=scinceUrbanEnvironment(context);return data?[{headers:['Características del entorno urbano · 2020','En todas','En alguna','En ninguna','No especificado','No aplica'],rows:data.features.map(f=>[f.label,String(f.all),String(f.some),String(f.none),String(f.notSpecified),String(f.notApplicable)])}]:[];}
export function scinceUrbanEnvironmentNotes(context?:ScinceDocumentContext){const d=scinceUrbanEnvironment(context);return d?[`Entorno urbano 2020: ${d.matchedManzanas}/${d.requestedManzanas} manzanas con correspondencia de clave, ${d.partiallyIntersectedManzanas} parcialmente intersectadas.`,...d.limitations,'Fuente: '+d.sourceUrl+' · SHA-256: '+d.packageSha256]:[];}
