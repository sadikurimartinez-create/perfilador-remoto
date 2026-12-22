import {scinceReferenceTotals,formatScinceReferenceTotal,scinceSpatialReferenceEnvelope,scinceSpatialEnvelopeReading} from './scinceReferenceTotals';
import {summarizeDenueActivities} from './denueEconomicProfile';
import type {InstitutionalReportInput} from './institutionalReportPublicationContract';
import {deserializeCanonicalGeographyFromFirestore,getCanonicalGeographyCoordinates} from './canonicalProjectGeography';

/** Remove only repeated complete paragraphs in the print projection. The signed
 * human record and its original wording remain intact in the source registry. */
export function uniqueInstitutionalParagraphs(text:string):string{
 const seen=new Set<string>();
 return text.split(/\n\s*\n/).filter(paragraph=>{const key=paragraph.replace(/\s+/g,' ').trim();if(!key||seen.has(key))return false;seen.add(key);return true;}).join('\n\n');
}

export function institutionalTerritoryReading(input:InstitutionalReportInput):string{
 const geography=deserializeCanonicalGeographyFromFirestore(input.geography);
 if(!geography)return 'La delimitación territorial no está disponible para este documento.';
 const points=getCanonicalGeographyCoordinates(geography),coordinate=(p:{lat:number;lng:number})=>p.lat.toFixed(6)+', '+p.lng.toFixed(6);
 const area=input.scinceContext?.publicationStatus==='PUBLISHABLE'?input.scinceContext.snapshot.multiunit?.scinceAnalysisArea:undefined;
 return (geography.type==='CORRIDOR'?`La unidad de estudio es un corredor definido por ${points.length} vértices. Su nodo inicial se ubica en ${coordinate(points[0])} y su nodo final en ${coordinate(points[points.length-1])}.`:geography.type==='INDIVIDUAL'?`La unidad de estudio parte del punto ${coordinate(points[0])}.`:'La unidad de estudio corresponde al polígono validado del expediente.')+(area?` Para contextualizarlo se consulta un área de ${area.analysisRadiusMeters.toLocaleString('es-MX')} metros de radio. Esta área amplía la lectura del entorno y no sustituye la delimitación de la unidad de estudio.`:' La consulta de contexto se distingue de la geografía rectora.');
}

/** Display aliases only. Complete identities remain in the lossless document data. */
export function reportReference(value:string){return value.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,id=>'Ref. '+id.slice(0,8)+'…'+id.slice(-4));}
export function institutionalEditorialText(value:string):string{
 const labels:Record<string,string>={SUPPORTED:'Con soporte documental',PARTIALLY_SUPPORTED:'Con soporte parcial',PARTIALLY_SUPPORTED_RELATION:'Relación con soporte parcial',OBSERVED:'Dato observado',DERIVED:'Dato derivado',LIMITATION:'Limitación',HYPOTHESIS:'Hipótesis',PENDING_REVIEW:'Pendiente de revisión',EVIDENCE:'Evidencia',ANALYSIS:'Análisis',TRAZABLE:'Con trazabilidad',INEGI_DENUE:'INEGI DENUE',EVIDENCIA_VISUAL_SELECCIONADA:'Evidencia visual seleccionada'};
 return reportReference(value).replace(/TEMPORAL[ _]COMPARISON/g,'Comparación temporal').replace(/\bCORRIDOR\b/g,'Corredor').replace(/\bTRACEABLE\b/g,'Con trazabilidad').replace(/\b(?:SUPPORTED|PARTIALLY_SUPPORTED|PARTIALLY_SUPPORTED_RELATION|OBSERVED|DERIVED|LIMITATION|HYPOTHESIS|PENDING_REVIEW|EVIDENCE|ANALYSIS|TRAZABLE|INEGI_DENUE|EVIDENCIA_VISUAL_SELECCIONADA)\b/g,s=>labels[s])
 .replace(/invalid coordinates;?\s*missing coordinates/gi,'coordenadas ausentes o no válidas').replace(/missing coordinates/gi,'coordenadas no registradas').replace(/missing traceabilityId/gi,'identificación de trazabilidad no registrada')
 .replace(/DENUE_DISPLAY_SELECTION_FOR_CARTOGRAPHIC_LEGIBILITY/g,'Selección de puntos para legibilidad del mapa').replace(/DENUE_DISPLAY_SELECTION_NOT_ANALYTICAL_RANKING/g,'La selección cartográfica no ordena prioridades analíticas').replace(/DENUE_DISPLAY_SELECTION_DOES_NOT_MODIFY_SOURCE_UNIVERSE/g,'Se conserva el universo completo de establecimientos')
 .replace(/\b(?:pandillas-cross)-[A-Za-z0-9-]+/g,'cruce documental de Pandillas').replace(/\binstitutional-analysis-[A-Za-z0-9-]+/g,'análisis institucional').replace(/SHA-256:\s*[0-9a-f]{64}/gi,'Huella de integridad conservada en los datos integrados')
 .replace(/La referencia referencia documentada/g,'La referencia documentada').replace(/Provenance del ensamblaje:/g,'Referencia de integración:').replace(/en el anexo\b/gi,'en los datos integrados del informe').replace(/Cruce de anexo revisado/g,'Cruce de documento aportado y revisado');
}

/** Source-bound descriptive synthesis; no temporal projection or unsupported ratios. */
export function institutionalProfileReading(input:InstitutionalReportInput):string[]{
 const rows=new Map(scinceReferenceTotals(input.scinceContext).map(r=>[r.code,r])),text:string[]=[];
 const envelope=scinceSpatialReferenceEnvelope(input.scinceContext);if(envelope)text.push(scinceSpatialEnvelopeReading(envelope));
 const count=(code:string)=>rows.get(code),display=(code:string)=>{const r=rows.get(code)!;return (r.missingUnits?'al menos ':'aproximadamente ')+r.total.toLocaleString('es-MX');};
 const coverage=(code:string)=>{const r=rows.get(code)!;return r.missingUnits?' (subtotal disponible; '+r.missingUnits+' unidades censales sin dato publicable)':'';};
 if(count('POBTOT'))text.push(`Perfil demográfico de referencia. El conjunto de unidades censales seleccionadas registra ${display('POBTOT')} personas en 2020, con datos en ${count('POBTOT')!.availableUnits} de ${count('POBTOT')!.unitCount} unidades censales seleccionadas.${count('POB0_14')?' La población de 0 a 14 años suma '+display('POB0_14')+' personas'+coverage('POB0_14')+'.':''}${count('POB65_MAS')?' La población de 65 años y más suma '+display('POB65_MAS')+' personas'+coverage('POB65_MAS')+'.':''} Estos conteos permiten describir la composición etaria del entorno, sin atribuir características a personas concretas.`);
 if(count('VIVPAR_HAB'))text.push(`Condiciones residenciales de referencia. Se registran ${display('VIVPAR_HAB')} viviendas particulares habitadas${coverage('VIVPAR_HAB')}.${count('VPH_INTER')?' Las viviendas habitadas con internet suman '+display('VPH_INTER')+coverage('VPH_INTER')+'.':''}${count('PCON_DISC')?' La población con discapacidad registrada suma '+display('PCON_DISC')+' personas'+coverage('PCON_DISC')+'.':''} Las coberturas de cada indicador pueden diferir; los datos faltantes no se interpretan como ausencia del servicio o de la condición.`);
 const denue=summarizeDenueActivities(input.denuePois??[]);
 if(denue.total)text.push(`Composición económica observada. INEGI DENUE incorporado reúne ${denue.total.toLocaleString('es-MX')} establecimientos. Las actividades con más registros son ${denue.activities.slice(0,3).map(r=>r.label.toLocaleLowerCase('es-MX')+' ('+r.count.toLocaleString('es-MX')+')').join('; ')}. Esta distribución documenta la presencia de actividades económicas en el entorno; no mide afluencia, horarios, empleo ni ocurrencia delictiva. ${input.hypothesis.purposeKind==='ANALYSIS_OBJECTIVE'?'Su pertinencia para el objetivo requiere contrastar los registros con las observaciones de campo.':'Su relación con la hipótesis requiere contrastar los registros con las observaciones de campo.'}`);
 return text;
}

export const INSTITUTIONAL_CENSUS_SCOPE='Las cifras 2020 suman unidades censales completas seleccionadas de un mismo nivel, incluidas las parcialmente intersectadas. Describen el entorno censal de referencia, no un conteo exacto de habitantes dentro del área ni una proyección al año de emisión. «Al menos» identifica un subtotal por datos faltantes o suprimidos. No se distribuye población por superficie.';
