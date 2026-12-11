import type {PolygonDiagnostic} from './polygonDiagnostic';
import {safeSupplementUrl,SUPPLEMENT_LABELS,type SupplementPanorama} from './polygonDiagnosticSupplements';
const escape=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const e=escape;
type Tools={table:(head:string[],rows:unknown[][])=>string;bars:(title:string,rows:{value:string|null;records:number}[])=>string;map:(title:string,points:{lat:number;lng:number;label:string;equipment?:string}[],caption:string)=>string};
const states:Record<string,string>={READY:'Disponible',PARTIAL:'Parcial / con vacíos',RUNNING:'En proceso',UNAVAILABLE:'Fuente no disponible',UNCONFIRMED:'Intento no confirmado'};
const visualLabels:Record<string,string>={basuraOEscombro:'Posible basura o escombro',malezaOCrecimientoExcesivo:'Posible maleza',inmueblesAbandonados:'Señal visual compatible con desuso; requiere verificación',posiblesGrafitisOMarcaje:'Posibles grafitis',bajaIluminacionONoche:'Imagen nocturna o poca iluminación',vehiculosAbandonados:'Señal visual en vehículo; requiere verificación',estructurasImprovisadas:'Posibles estructuras improvisadas'};
export const diagnosticVisualLabels=(p:SupplementPanorama)=>p.observations.map(v=>visualLabels[v]??'Señal visual pendiente de revisión').join('; ');
const link=(url:string,label:string)=>{const safe=safeSupplementUrl(url);return safe?`<a href="${e(safe)}" target="_blank" rel="noopener noreferrer">${e(label)}</a>`:e(label);};
export function polygonSupplementSectionCount(report:PolygonDiagnostic){const items=(report.supplements?.items??[]).filter(i=>!report.supplements?.selection||report.supplements.selection.sources.includes(i.source));return (items.some(i=>i.source==='DENUE')?2:0)+(items.some(i=>i.source==='RSS'||i.source==='GOOGLE')?1:0)+(items.some(i=>i.source==='STREETVIEW')?1:0);}
export function renderPolygonSupplementSections(report:PolygonDiagnostic,t:Tools){
 const bundle=report.supplements;if(!bundle)return '';
 const forSource=(source:string)=>bundle.items.filter(i=>i.source===source&&(!bundle.selection||bundle.selection.sources.includes(i.source)));
 const heading=(cvegeo:string)=>e(report.colonies.find(c=>c.cvegeo===cvegeo)?.name??cvegeo);
 const notes=(notes:string[])=>`<ul class="note">${notes.map(n=>`<li>${e(n)}</li>`).join('')}</ul>`;
 const status=(item:typeof bundle.items[number])=>`<h3>${heading(item.cvegeo)} · ${e(SUPPLEMENT_LABELS[item.source])}</h3><p>${e(states[item.status])} · revisión ${item.revision}${item.data?' · consulta '+e(item.data.acquiredAt):''}</p>${item.reason?`<p>${e(item.reason)}</p>`:''}`;
 let html='',section=6;
 if(forSource('DENUE').length){html+=`<h2>${section++}. Entorno económico</h2><p>El directorio describe actividades registradas; no acredita hechos ilícitos ni permite asignar peligrosidad a un establecimiento.</p>`;
 const establishments=forSource('DENUE').filter(i=>i.data&&['READY','PARTIAL'].includes(i.status)).flatMap(i=>i.data!.establishments.map(u=>({...u,label:u.name+' · '+u.equipment})));
 if(establishments.length)html+=t.map('Actividades económicas observadas',establishments.slice(0,5000),'Ubicación de hasta 5000 establecimientos del directorio dentro de los polígonos; sin atribución de riesgo.');
 for(const i of forSource('DENUE')){html+=status(i);if(!i.data||!['READY','PARTIAL'].includes(i.status))continue;const data=i.data;
  html+=t.table(['Medida','Valor'],data.statistics.filter(s=>!s.label.startsWith('Actividad:')&&!s.label.startsWith('Equipamiento:')).map(s=>[s.label,s.value]));
  html+=t.bars('Actividades económicas observadas',data.statistics.filter(s=>s.label.startsWith('Actividad:')).map(s=>({value:s.label.replace('Actividad: ',''),records:s.value})));
  html+=t.table(['Establecimiento','Actividad','Equipamiento'],data.establishments.slice(0,100).map(u=>[u.name,u.activity,u.equipment]))+`<p class="note">Vista tabular de hasta 100 establecimientos. ${data.omitted} registros omitidos de esta vista por límite de tamaño; la evidencia original permanece archivada.</p>`+notes([...data.limitations,...(data.viewLimits?[`Vista acotada: hasta ${data.viewLimits.establishments} establecimientos por colonia y ${data.viewLimits.statistics} medidas; ${data.viewLimits.omittedStatistics} medidas fuera de la vista. La evidencia original se conserva.`]:[])]);
 }
 html+=`<h2>${section++}. Equipamientos y recursos para intervención</h2><p>Escuelas, servicios de salud, espacios culturales y de recreación identificados por actividad SCIAN son posibles puntos de coordinación. Se deben verificar servicio, horarios, acceso y capacidad antes de proponer su uso.</p>`;
 const equipment=establishments.filter(u=>u.equipment!=='Sin clasificación de equipamiento');
 if(equipment.length)html+=t.map('Equipamientos identificados en el directorio',equipment,'Ubicación de equipamientos por clasificación SCIAN; no certifica disponibilidad para un programa.');
 for(const i of forSource('DENUE')){html+=status(i);if(!i.data||!['READY','PARTIAL'].includes(i.status))continue;
  html+=t.bars('Equipamientos por clasificación SCIAN observada',i.data.statistics.filter(s=>s.label.startsWith('Equipamiento:')).map(s=>({value:s.label.replace('Equipamiento: ',''),records:s.value})));
  html+=t.table(['Equipamiento','Actividad registrada','Clasificación'],i.data.establishments.filter(u=>u.equipment!=='Sin clasificación de equipamiento').map(u=>[u.name,u.activity,u.equipment]));
 }
 }
 if(forSource('RSS').length||forSource('GOOGLE').length){html+=`<h2>${section++}. Referencias y contexto de fuentes abiertas</h2><p>Publicaciones pendientes de corroboración. Se conservan fecha y procedencia; no se convierten en eventos estadísticos ni en hechos geolocalizados.</p>`;
 for(const i of [...forSource('RSS'),...forSource('GOOGLE')]){html+=status(i);if(!i.data||!['READY','PARTIAL'].includes(i.status))continue;
  html+=`<p>Se recuperaron ${i.data.articles.length} referencias en ${heading(i.cvegeo)}: ${i.data.articles.filter(a=>a.period==='WITHIN_PUBLICATION_PERIOD').length} con publicación dentro del periodo, ${i.data.articles.filter(a=>a.period==='OUTSIDE_PUBLICATION_PERIOD').length} fuera de él y ${i.data.articles.filter(a=>a.period==='UNKNOWN').length} sin fecha verificable. Los siguientes extractos muestran el contexto sustentado por cada referencia.</p>`;
  for(const a of i.data.articles)html+=`<article><h4>${link(a.url,a.title)}</h4><p>${e(a.publisher)} · publicación: ${e(a.publishedAt??'Fecha no verificada')} · ${e(a.period==='WITHIN_PUBLICATION_PERIOD'?'Publicación dentro del periodo':a.period==='OUTSIDE_PUBLICATION_PERIOD'?'Publicación fuera del periodo':'Periodo no verificable')}</p>${a.citations.map(q=>`<p class="note">Extracto de cita del proveedor (hasta 600 caracteres; pendiente de revisión): ${e(q)}</p>`).join('')}</article>`;
  html+=`<p class="note">Referencias omitidas de la vista: ${i.data.omitted}.</p>`+notes(i.data.limitations);
 }
 }
 if(forSource('STREETVIEW').length){html+=`<h2>${section++}. Observación urbana con Street View</h2>`;
 const panoramas=forSource('STREETVIEW').filter(i=>i.data&&['READY','PARTIAL'].includes(i.status)).flatMap(i=>i.data!.panoramas.filter(p=>['ANALYZED','IMAGE_AVAILABLE'].includes(p.status)).map(p=>({...p,label:(p.captureDate??'Sin fecha')+' · '+diagnosticVisualLabels(p)})));
 if(panoramas.length)html+=t.map('Panoramas observados dentro del polígono',panoramas,'Puntos de una muestra vial, sin cobertura visual continua; consultar fecha de imagen.');
 for(const i of forSource('STREETVIEW')){html+=status(i);if(!i.data||!['READY','PARTIAL'].includes(i.status))continue;
  html+=t.table(['Medida','Valor'],i.data.statistics.map(s=>[s.label,s.value]));
  html+=t.table(['Punto','Estado','Fecha de imagen','Señales visuales propuestas'],i.data.panoramas.map(p=>[p.sampleId,p.status,p.captureDate??'Sin fecha de imagen',diagnosticVisualLabels(p)||'Sin señales propuestas']));
  for(const p of i.data.panoramas.filter(p=>['ANALYZED','IMAGE_AVAILABLE'].includes(p.status)&&p.panoId)){
   const params=new URLSearchParams({lat:String(p.lat),lng:String(p.lng),pano:p.panoId!,size:'640x480'});
   html+=`<figure><img src="/api/proxy-image?${e(params.toString())}" width="640" height="480" style="max-width:100%;height:auto" alt="Street View del punto ${e(p.sampleId)}"/><figcaption>${e(p.sampleId)} · imagen ${e(p.captureDate??'sin fecha verificada')} · ${e(p.copyright??'Google Street View')}</figcaption><p>${e(diagnosticVisualLabels(p)||'Punto de observación del entorno vial; sin señales visuales propuestas.')}.</p><p>Motivo de inclusión: ${e(p.observations.length?'documentar las señales visuales propuestas en '+(report.colonies.find(c=>c.cvegeo===i.cvegeo)?.name??i.cvegeo)+' y orientar su contraste con los registros del área':'documentar la cobertura de observación vial en '+(report.colonies.find(c=>c.cvegeo===i.cvegeo)?.name??i.cvegeo)+'; este punto no aporta por sí mismo una señal específica vinculada a incidentes')}. Ubicación del punto: ${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}. Relación con el diagnóstico: contexto físico de la colonia; no establece vínculo con una pandilla ni confirma un incidente</p><p class="note">Observación de una imagen histórica, pendiente de revisión; no acredita situación actual ni hechos delictivos. La imagen se solicita al visualizar mediante el identificador del panorama guardado; el proveedor puede retirarla.</p></figure>`;
  }
  html+=i.data.panoramas.filter(p=>p.link).map(p=>`<p>${link(p.link!,'Abrir panorama '+p.sampleId)} · ${e(p.copyright??'Atribución no informada')}</p>`).join('');html+=notes(i.data.limitations);
 }
 }
 return html;
}
