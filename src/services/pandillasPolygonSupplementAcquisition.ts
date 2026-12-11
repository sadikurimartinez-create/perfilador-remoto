import {acquireGoogleNewsSearch} from '@/lib/googleNewsSearch';
import {classifyExternalFailure} from '@/utils/externalProviderError';
import {diagnosticSearchTerms} from '@/modules/pandillas/diagnosticSearchTerms';
import 'server-only';
import {queryDenue} from '@/lib/denueClient';
import {denueActivityCode} from '@/lib/denueActivityCode';
import {selectDiagnosticWebReferences} from '@/modules/pandillas/diagnosticWebReferences';
import {acquireGoogleWebContext} from '@/lib/googleWebSearch';
import {searchNewsOsint} from '@/lib/newsOsint';
import {acquireStreetViewRoadPlan,inspectDiagnosticSweepPoint as inspectSweepPoint} from '@/lib/streetViewSweepProvider';
import {territoryDistanceMeters,type TerritorySweepEnvelope} from '@/modules/pandillas/pandillasTerritoryGeometry';
import {INEGI_MUNICIPALITIES} from '@/modules/pandillas/pandillasInfluenceSelection';
import {pointInDiagnosticPolygon,safeSupplementUrl,supplementPublicationPeriod,type SupplementData,type DiagnosticSupplementSource,type SupplementEstablishment} from '@/modules/pandillas/polygonDiagnosticSupplements';
import type {DiagnosticColony,PolygonDiagnostic} from '@/modules/pandillas/polygonDiagnostic';
export interface SupplementAcquisitionContext {report:PolygonDiagnostic;colony:DiagnosticColony;envelope:TerritorySweepEnvelope;previous:SupplementData|null;checkpoint:()=>Promise<void>}
const blank=():SupplementData=>({acquisitionVersion:'HISTORICAL_VISUAL_V2',acquiredAt:new Date().toISOString(),limitations:[],articles:[],establishments:[],panoramas:[],statistics:[],omitted:0,partial:false});
/** Conservative covering circles are acquisition windows; exact polygon membership is checked afterwards. */
export function diagnosticCoveringTiles(envelope:TerritorySweepEnvelope){
 if(envelope.radiusMeters<=5000)return [{center:envelope.center,radiusMeters:envelope.radiusMeters}];
 const {south,north,west,east}=envelope.bounds,latSteps=Math.max(1,Math.ceil((north-south)/0.035)),lngSteps=Math.max(1,Math.ceil((east-west)/0.035));
 if(latSteps*lngSteps>16)throw Error('POLYGON_SUPPLEMENT_TERRITORY_CAPACITY');
 const tiles=[];for(let y=0;y<latSteps;y++)for(let x=0;x<lngSteps;x++){
  const lowLat=south+(north-south)*y/latSteps,highLat=south+(north-south)*(y+1)/latSteps,lowLng=west+(east-west)*x/lngSteps,highLng=west+(east-west)*(x+1)/lngSteps;
  const center={lat:(lowLat+highLat)/2,lng:(lowLng+highLng)/2},radiusMeters=Math.ceil(Math.max(...[lowLat,highLat].flatMap(lat=>[lowLng,highLng].map(lng=>territoryDistanceMeters(center,{lat,lng})))));
  if(radiusMeters>5000)throw Error('POLYGON_SUPPLEMENT_TERRITORY_CAPACITY');tiles.push({center,radiusMeters:Math.max(1,radiusMeters)});
 }return tiles;
}
export function diagnosticEquipment(raw:Record<string,unknown>){
 const code=denueActivityCode(raw)??'';
 if(/^61\d{4}$/.test(code))return 'Educación';if(/^62\d{4}$/.test(code))return 'Salud y asistencia social';
 if(/^8132\d{2}$/.test(code))return 'Iglesias y organizaciones religiosas';if(/^712\d{3}$/.test(code))return 'Cultura';if(/^713\d{3}$/.test(code))return 'Recreación y deporte';return 'Sin clasificación de equipamiento';
}
export function createPolygonSupplementAcquisition(overrides:Partial<{denue:typeof queryDenue;google:typeof acquireGoogleWebContext;webIndex:typeof acquireGoogleNewsSearch;rss:typeof searchNewsOsint;roads:typeof acquireStreetViewRoadPlan;inspect:typeof inspectSweepPoint}>={}){
 const d={denue:queryDenue,google:acquireGoogleWebContext,webIndex:acquireGoogleNewsSearch,rss:searchNewsOsint,roads:acquireStreetViewRoadPlan,inspect:inspectSweepPoint,...overrides};
 return async(source:DiagnosticSupplementSource,c:SupplementAcquisitionContext):Promise<{data:SupplementData;evidence:unknown}>=>{
  const {report,colony,checkpoint}=c,data=blank(),inside=(p:{lat:number;lng:number})=>pointInDiagnosticPolygon(colony.geometry,p);
  const municipality=INEGI_MUNICIPALITIES[Number(colony.municipalityCode)-1];
  const gangNames=[...new Set((colony.gangs??[]).map(g=>g.name))],queryNames=gangNames.slice(0,8).map(n=>n.slice(0,100));
  const searchTerms=diagnosticSearchTerms(queryNames);
  const criteria={objective:'Documentar publicaciones sobre riñas, personas lesionadas, peleas y enfrentamientos en la colonia y municipio consultados.',initialHypothesis:'Los hallazgos requieren corroboración documental independiente.',startDate:report.request.from,endDate:report.request.to,instruction:'Buscar junto con colonia, municipio y Aguascalientes estos términos y variantes: '+JSON.stringify(diagnosticSearchTerms())+'. Agrupaciones autorizadas: '+JSON.stringify(queryNames)+'. No buscar particulares. Separar fecha de publicación y del hecho; conservar referencias y vacíos. No atribuir hechos por proximidad.'};
  await checkpoint();
  if(source==='DENUE'){
   const tiles=diagnosticCoveringTiles(c.envelope),evidence:unknown[]=[],units=new Map<string,SupplementEstablishment>(),conflicts=new Set<string>(),missingActivityCodes=new Set<string>();let outside=0,failed=0,invalid=0,duplicates=0;
   for(const tile of tiles){await checkpoint();let result;
    try{result=await d.denue(tile.center.lat,tile.center.lng,tile.radiusMeters,'todos');}catch{failed++;continue;}await checkpoint();
    invalid+=result.coverage.invalid;duplicates+=result.coverage.duplicates;evidence.push(result);const rawById=new Map(result.records.map(r=>[String(r.Id),r]));
    for(const u of result.unidades){if(!inside(u)){outside++;continue;}const raw=rawById.get(u.id)??{};
     if(!denueActivityCode(raw))missingActivityCodes.add(u.id);
     const projected={id:u.id,name:u.nombre,activity:u.actividad??'Sin actividad informada',equipment:diagnosticEquipment(raw),lat:u.lat,lng:u.lng},previous=units.get(u.id);
     if(conflicts.has(u.id))continue;if(previous&&JSON.stringify(previous)!==JSON.stringify(projected)){units.delete(u.id);conflicts.add(u.id);continue;}
     if(previous){duplicates++;continue;}units.set(u.id,projected);
    }
   }
   if(failed===tiles.length)throw Error('POLYGON_SUPPLEMENT_PROVIDER_UNAVAILABLE');
   const values=[...units.values()].sort((a,b)=>a.id.localeCompare(b.id)),activities=new Map<string,number>(),equipment=new Map<string,number>();
   values.forEach(u=>{activities.set(u.activity,(activities.get(u.activity)??0)+1);equipment.set(u.equipment,(equipment.get(u.equipment)??0)+1);});
   const unclassified=values.filter(u=>missingActivityCodes.has(u.id)).length;
   data.establishments=values.slice(0,5000);data.omitted=Math.max(0,values.length-5000);data.partial=!!(failed||invalid||conflicts.size||data.omitted||unclassified);
   data.statistics=[{label:'Establecimientos observados dentro del polígono',value:values.length},{label:'Consultas realizadas',value:tiles.length},{label:'Consultas fallidas',value:failed},{label:'Registros inválidos',value:invalid},{label:'Registros externos descartados',value:outside},{label:'Duplicados de directorio descartados',value:duplicates},{label:'Identificadores contradictorios excluidos',value:conflicts.size},{label:'Registros sin código SCIAN interpretable',value:unclassified},
    ...[...equipment].map(([label,value])=>({label:'Equipamiento: '+label,value})),...[...activities].sort((a,b)=>b[1]-a[1]).map(([label,value])=>({label:'Actividad: '+label,value}))];
   data.limitations=['Directorio consultado en la fecha de adquisición; el periodo del diagnóstico no es un filtro histórico del DENUE.','Ventanas circulares de adquisición que cubren la envolvente; cada establecimiento se filtra después por el polígono exacto, incluidos huecos y partes.','Conteos del directorio observado, sin garantía de exhaustividad, operación actual, acceso público, capacidad de atención ni relación con delitos.','Equipamientos clasificados por código SCIAN explícito o contenido en una CLEE de estructura válida (61, 62, 712 y 713); códigos contradictorios se excluyen de la clasificación. No se infiere equipamiento por el nombre.','Hasta 5000 establecimientos en la vista; las distribuciones incluyen todos los identificadores válidos observados. No sumar establecimientos compartidos entre colonias.'];
   return {data,evidence:{tiles,results:evidence}};
  }
  if(source==='GOOGLE'){
   let result;
   try{
    result=await d.google(colony.name+' · municipio '+municipality,criteria);await checkpoint();
    if(result.status==='UNVERIFIED')throw Error('POLYGON_SUPPLEMENT_UNVERIFIED_SOURCE');
   }catch(error){
    await checkpoint();
    const failure=classifyExternalFailure(error).failure;
    const fallback=await d.webIndex(colony.name,municipality,queryNames,criteria);await checkpoint();
    const articles=fallback.acquisition.articles.filter(a=>safeSupplementUrl(a.link));
    data.articles=articles.slice(0,40).map((a,i)=>({id:'google-index-'+i,title:a.title,url:safeSupplementUrl(a.link)!,publisher:new URL(a.link).hostname,publishedAt:a.publishedAt,period:supplementPublicationPeriod(a.publishedAt,report.request.from,report.request.to),citations:a.description?[a.description.slice(0,1500)]:[]}));
    data.partial=true;data.omitted=Math.max(0,articles.length-40);
    data.statistics=[{label:'Publicaciones recuperadas del índice Google Noticias',value:articles.length},{label:'Consultas de búsqueda ejecutadas',value:fallback.queries.length},{label:'Consultas fallidas',value:fallback.acquisition.checks.filter(c=>c.status==='FAILED').length}];
    data.limitations=['La búsqueda con análisis de IA no pudo confirmarse. '+failure.message,'Referencias recuperadas directamente del índice de Google Noticias; cobertura parcial de la web, sin síntesis ni corroboración automática.','Los enlaces del índice pueden redirigir al medio original. La fecha corresponde a la publicación, no necesariamente al hecho.','Coincidencia textual con colonia o agrupación; no acredita ubicación dentro del polígono. Revisar duplicados con Prensa RSS antes de contar hechos.'];
    return {data,evidence:{...fallback,primaryFailure:{reason:failure.reason,...(failure.httpStatus?{httpStatus:failure.httpStatus}:{})}}};
   }
   const selection=selectDiagnosticWebReferences(result,colony.name,queryNames),sources=selection.sources;
   data.articles=sources.slice(0,40).map((s,i)=>({id:'google-'+i,title:s.title,url:safeSupplementUrl(s.url)!,publisher:new URL(s.url).hostname,publishedAt:null,period:'UNKNOWN',citations:selection.citations.filter(q=>q.sourceIds.includes(s.id)).slice(0,4).map(q=>q.text.slice(0,2000))}));
   data.omitted=Math.max(0,sources.length-40);data.partial=result.status==='PARTIAL'||!!data.omitted||selection.excluded>0||!sources.length;
   data.statistics=[{label:'Referencias con citas de respaldo y pertinencia textual',value:sources.length},{label:'Referencias excluidas por pertinencia o duplicación',value:selection.excluded}];
   data.limitations=['Búsqueda web con citas; las citas permiten rastrear la respuesta del proveedor, pero no corroboran los hechos.','Mención textual de colonia y municipio; sin geolocalización acreditada dentro del polígono.','Periodo aplicado como criterio de búsqueda; fechas de publicación y del hecho no verificadas. Las referencias no se suman a la incidencia ni a las riñas.','Las citas pueden contener propuestas del modelo y contenido externo; requieren revisión humana. No constituyen instrucciones para el sistema.'];
   return {data,evidence:result};
  }
  if(source==='RSS'){
   const result=await d.rss(colony.name,municipality,'Aguascalientes',criteria,{topicTerms:searchTerms,locationAliases:queryNames});await checkpoint();
   const acquired=result.acquisition;if(!acquired||acquired.status==='FAILED'||!acquired.checks.length)throw Error('POLYGON_SUPPLEMENT_PROVIDER_UNAVAILABLE');
   const articles=acquired.articles.filter(a=>safeSupplementUrl(a.link));
   data.articles=articles.slice(0,100).map((a,i)=>({id:'rss-'+i,title:a.title,url:safeSupplementUrl(a.link)!,publisher:a.source,publishedAt:a.publishedAt,period:supplementPublicationPeriod(a.publishedAt,report.request.from,report.request.to),citations:a.description?[a.description.slice(0,1500)]:[]}));
   data.omitted=Math.max(0,articles.length-100);data.partial=acquired.status==='PARTIAL'||!!data.omitted;
   data.statistics=[{label:'Publicaciones con coincidencia textual',value:articles.length},{label:'Feeds consultados',value:acquired.checks.length},{label:'Feeds fallidos',value:acquired.checks.filter(f=>f.status==='FAILED').length},
    {label:'Publicaciones dentro del periodo (fecha de publicación)',value:articles.filter(a=>supplementPublicationPeriod(a.publishedAt,report.request.from,report.request.to)==='WITHIN_PUBLICATION_PERIOD').length},
    {label:'Publicaciones sin fecha verificable',value:articles.filter(a=>supplementPublicationPeriod(a.publishedAt,report.request.from,report.request.to)==='UNKNOWN').length}];
   data.limitations=['Se combinan feeds recientes con búsquedas de noticias indexadas por colonia y agrupaciones durante el periodo solicitado; no es una hemeroteca exhaustiva.','La coincidencia de nombre es textual y puede ser ambigua; el municipio no queda corroborado por esa coincidencia. No se asignan coordenadas.','Se distingue fecha de publicación del hecho. Publicaciones fuera del periodo o sin fecha se conservan con etiqueta explícita, sin incorporarlas al conteo de hechos.','La deduplicación por URL del recolector no demuestra independencia de eventos; revisar las propuestas de duplicados.'];
   return {data,evidence:{...result,searchTerms,locationAliases:queryNames}};
  }
  const plans:unknown[]=[],previous=c.previous;let plan=previous?.streetPlan;
  if(!plan){const points=new Map<string,{id:string;roadId:string;lat:number;lng:number}>();let referenceYear=0,sourceHash='';
   for(const tile of diagnosticCoveringTiles(c.envelope)){await checkpoint();const p=await d.roads({colonyName:colony.name,...tile});await checkpoint();plans.push({...p,points:undefined});
    if(sourceHash&&sourceHash!==p.roadSourceSha256)throw Error('POLYGON_SUPPLEMENT_CONTEXT_CHANGED');referenceYear=p.roadReferenceYear;sourceHash=p.roadSourceSha256;
    for(const pt of p.points)if(inside(pt))points.set(pt.lat.toFixed(7)+':'+pt.lng.toFixed(7),pt);
    if(points.size>20000)throw Error('POLYGON_SUPPLEMENT_TERRITORY_CAPACITY');
   }
   const ordered=[...points.values()].sort((a,b)=>a.lat-b.lat||a.lng-b.lng),count=Math.min(12,ordered.length);
   const chosen=Array.from({length:count},(_,i)=>({...ordered[count===1?0:Math.round(i*(ordered.length-1)/(count-1))],id:'polygon-sample-'+i}));
   plan={points:chosen,cursor:0,availableSamples:ordered.length,seenPanoramas:[],roadSourceSha256:sourceHash,roadReferenceYear:referenceYear,initialSampleCount:chosen.length,retryRound:0};
  }
  let retained=previous?.panoramas??[];
  if(previous&&plan.cursor>=plan.points.length){
   const gaps=new Set(previous.panoramas.filter(p=>['FAILED','NO_IMAGERY','OUTSIDE_AREA'].includes(p.status)).map(p=>p.sampleId));
   const pending=plan.points.filter(p=>gaps.has(p.id));
   if(pending.length){plan={...plan,points:pending,cursor:0,initialSampleCount:plan.initialSampleCount??plan.points.length,retryRound:(plan.retryRound??0)+1};retained=retained.filter(p=>!gaps.has(p.sampleId));}
  }
  const seen=new Set(plan.seenPanoramas),observations=[...retained],raw:unknown[]=[];
  for(const pt of plan.points.slice(plan.cursor,plan.cursor+2)){
   await checkpoint();let result:Awaited<ReturnType<typeof inspectSweepPoint>>;
   const circle={colonyName:colony.name,center:{lat:pt.lat,lng:pt.lng},radiusMeters:100};
   try{result=await d.inspect(circle,pt,seen,undefined,undefined,inside);}catch{result={sampleId:pt.id,sampleCoordinates:{lat:pt.lat,lng:pt.lng},status:'FAILED'} as any;}
   await checkpoint();raw.push(result);
   const ok=['ANALYZED','IMAGE_AVAILABLE'].includes(result.status)&&'coordinates' in result&&inside(result.coordinates),labels:string[]=[];
   if(ok){seen.add(result.panoId);for(const capture of result.captures??[])for(const [indicator,on] of Object.entries(capture.indicators??{}))if(on)labels.push(indicator);}
   observations.push({sampleId:pt.id,status:['ANALYZED','IMAGE_AVAILABLE'].includes(result.status)?(ok?result.status:'OUTSIDE_AREA'):result.status,lat:ok?result.coordinates.lat:pt.lat,lng:ok?result.coordinates.lng:pt.lng,
    panoId:ok?result.panoId:null,captureDate:ok?result.captureDate:null,copyright:ok?result.copyright:null,link:ok?'https://www.google.com/maps/@?api=1&map_action=pano&pano='+encodeURIComponent(result.panoId):null,observations:[...new Set(labels)]});
  }
  data.streetPlan={...plan,cursor:Math.min(plan.cursor+2,plan.points.length),seenPanoramas:[...seen]};data.panoramas=observations;
  data.partial=observations.some(o=>o.status==='IMAGE_AVAILABLE')||!plan.points.length||data.streetPlan.cursor<plan.points.length||observations.some(o=>['FAILED','NO_IMAGERY','OUTSIDE_AREA'].includes(o.status));
  data.statistics=[{label:'Puntos viales disponibles dentro del polígono',value:plan.availableSamples},{label:'Muestra sistemática programada (máximo 12)',value:plan.initialSampleCount??plan.points.length},{label:'Puntos procesados en la ronda actual',value:data.streetPlan.cursor},{label:'Ronda de reconsulta de vacíos (0=inicial)',value:plan.retryRound??0},...['ANALYZED','IMAGE_AVAILABLE','NO_IMAGERY','OUTSIDE_AREA','DUPLICATE','FAILED'].map(s=>({label:s,value:observations.filter(o=>o.status===s).length}))];
  data.limitations=['Muestra sistemática de hasta 12 puntos de vialidades INEGI dentro del polígono, procesada en lotes de dos; no es un recorrido completo ni una muestra estadísticamente representativa.','La coordenada real de cada panorama se valida antes de descargar o analizar imágenes. Sin imagen, fallos y panoramas externos se registran como vacíos.','Se conserva la fecha de imagen disponible; no equivale a la fecha de consulta ni certifica la situación actual.','Las señales visuales propuestas por el analizador requieren revisión; no acreditan abandono, actividad delictiva ni pertenencia o control de pandillas.','Una imagen disponible sin análisis automático se conserva como referencia visual, sin señales inferidas.','Solo se consultan imágenes disponibles: no se recuperó un archivo histórico ni se compararon automáticamente grafitis.'];
  if(!plan.points.length)data.limitations.push('No se dispuso de puntos viales dentro del polígono; no existe cobertura visual acreditada.');
  return {data,evidence:{plans,batch:raw}};
 };
}
