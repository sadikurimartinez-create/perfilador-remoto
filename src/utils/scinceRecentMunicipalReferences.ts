import source from '../data/inegi/eic2025-ags-context.json';
import type {ScinceDocumentContext} from './scinceDocumentContext';
/** Supplemental municipality-wide source. Never substitutes or scales census-block observations. */
export function scinceRecentMunicipalReferences(context?:ScinceDocumentContext){
 if(context?.publicationStatus!=='PUBLISHABLE'||context.territorialFreshness!=='CURRENT'||!context.snapshot.multiunit||!Array.isArray(context.snapshot.multiunit.territorialUnits))return [];
 const codes=new Set(context.snapshot.multiunit.territorialUnits.filter(u=>/^\d{5,}$/.test(u.geographicCode)).map(u=>u.geographicCode.slice(0,5)));
 return source.records.filter(r=>codes.has(r.cvegeo)).map(r=>({...r,sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,metadataSha256:source.metadataSha256,note:'Contexto del municipio completo, Encuesta Intercensal 2025. Población en viviendas particulares habitadas: universo distinto de población total 2020. No es la población de la zona de estudio y no se utiliza para proyectarla.'}));
}
