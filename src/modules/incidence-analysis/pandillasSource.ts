import 'server-only';
import {createHash} from 'crypto';
import {getPool} from '@/lib/db';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {institutionalFirebaseIdentity} from '@/utils/institutionalFirebaseIdentity';
import {hasPandillasCatalogRead} from '@/services/pandillasCatalogReadAccess';
import type {InstitutionalActor} from '@/types/institutionalProjectAccess';
import {AnalysisError,type AnalysisInput} from './model';
import type {SourceSnapshot} from './executionTypes';
import type {PandillasReference} from './pandillasTypes';
import {projectPandillas} from './pandillasProjection';
import {normalizeLabel} from './eventAttributes';
async function currentActor(owner:string):Promise<InstitutionalActor>{
 const rows=(await getPool().query('SELECT id,username,role FROM users WHERE id::text=$1 LIMIT 2',[owner])).rows;
 if(rows.length!==1)throw new AnalysisError('PANDILLAS_ACCESS_REQUIRED',403);
 const identity=institutionalFirebaseIdentity(rows[0]),actor={institutionalUserId:identity.claims.institutionalUserId,username:rows[0].username,role:identity.claims.role} as InstitutionalActor;
 if(actor.institutionalUserId!==owner||!hasPandillasCatalogRead(actor))throw new AnalysisError('PANDILLAS_ACCESS_REQUIRED',403);return actor;
}
/** owner comes only from the authenticated analysis boundary or its scoped administrative worker. */
export async function readPandillasForAnalysis(owner:string,input:AnalysisInput):Promise<{reference:PandillasReference;sources:SourceSnapshot[]}>{
 const actor=await currentActor(owner);let rows:Record<string,unknown>[];
 try{const db=getInstitutionalAdminDb(),snapshot=await db.collection('pandillas').select('nombre','estatus','municipiosAsociados','coloniasAsociadas','drogasConsumidas','coordenadas','poligono','geometrias','cronologiaEventos','relaciones','projectId','deleted').limit(1001).get();if(snapshot.docs.length>1000)throw new AnalysisError('PANDILLAS_SOURCE_CAPACITY',413);
  const candidates=snapshot.docs.map(doc=>({...doc.data(),id:doc.id,__version:doc.updateTime?.toDate().toISOString()||''} as Record<string,unknown>)).filter(row=>(row.deleted===undefined||row.deleted===false)&&typeof row.projectId==='string'&&/^[A-Za-z0-9_-]+$/.test(row.projectId)&&!String(row.id).startsWith('static-gang-'));
  const parents=[...new Set(candidates.map(row=>String(row.projectId)))];if(parents.length>200)throw new AnalysisError('PANDILLAS_SOURCE_CAPACITY',413);
  const documents=parents.length?await db.getAll(...parents.map(id=>db.doc('projects/'+id))):[],active=new Set(documents.filter(doc=>{const data=doc.data();return doc.exists&&data&&(data.deleted===undefined||data.deleted===false)&&!data.lifecycleDeletionPending&&data.estado!=='ARCHIVADO'&&data.status!=='ARCHIVADO';}).map(doc=>doc.id));rows=candidates.filter(row=>active.has(String(row.projectId)));
 }catch(error){if(error instanceof AnalysisError)throw error;throw new AnalysisError('PANDILLAS_SOURCE_UNAVAILABLE',503);}
 const fresh=await currentActor(owner);if(fresh.username!==actor.username||fresh.role!==actor.role)throw new AnalysisError('PANDILLAS_ACCESS_REQUIRED',403);
 const reference=projectPandillas(rows,new Date().toISOString()),areaCounts=new Map<string,Set<string>>(),drugCounts=new Map<string,number>();for(const g of reference.groups){for(const a of g.areas){const key=normalizeLabel(a);if(!areaCounts.has(key))areaCounts.set(key,new Set());areaCounts.get(key)!.add(g.key);}for(const drug of new Set(g.substances.map(normalizeLabel)))drugCounts.set(drug,(drugCounts.get(drug)||0)+1);}
 // The consultation timestamp stays in reference metadata, outside reusable content.
 const {capturedAt,sha256,...content}=reference;
 const contentSha256=createHash('sha256').update(JSON.stringify(content)).digest('hex');
 const blocks=[{locator:'pandillas:alcance',text:'Consulta directa del módulo Pandillas al corte registrado en los metadatos del expediente. Registros maestros legibles en custodias activas: '+reference.groups.length+'. Relaciones declaradas resueltas: '+reference.relations.length+'. Entradas de cronología con fecha explícita: '+reference.events.length+'. El módulo dispone de información georreferenciada e individualizada. Esta consulta incorpora referencias grupales: '+reference.groups.filter(g=>g.point).length+' con punto geográfico y '+reference.groups.reduce((n,g)=>n+g.polygons.length,0)+' polígonos. La selección de campos de este expediente no define la totalidad del acervo de Pandillas. Las fechas de creación o actualización administrativa no se usan como fechas de hechos. El catálogo es una referencia declarada al corte y no acredita presencia histórica, pertenencia individual ni control territorial.'},
 ...[...areaCounts].map(([area,ids],i)=>({locator:'pandillas:area:'+(i+1),text:'Área o colonia declarada: '+area+'. Registros maestros que la refieren: '+ids.size+'. La coincidencia de nombre no sustituye la delimitación geográfica y puede ser ambigua entre municipios.'})),
 ...[...drugCounts].map(([drug,count],i)=>({locator:'pandillas:sustancia:'+(i+1),text:'Sustancia declarada en el catálogo de Pandillas: '+drug+'. Registros maestros con esa declaración: '+count+'. Se trata de una declaración del catálogo, no de una medición de consumo ni de transacciones.'}))];
 const base:SourceSnapshot={id:'platform:pandillas:context',name:'Pandillas · información seleccionada para el expediente',origin:'PLATFORM',role:'CONTEXT',version:contentSha256,sha256:contentSha256,hashScope:'NORMALIZED_QUERY_ROWS',coverage:null,rows:[],blocks,limitations:['Referencia actual declarada en el módulo; su vigencia histórica no está acreditada. Esta consulta incorpora campos grupales; no representa todo el contenido individualizado y georreferenciado disponible en Pandillas.'],profile:{received:reference.groups.length,accepted:reference.groups.length,duplicates:0,excludedByPeriod:0,missingCoordinates:0,columns:{areas:'coloniasAsociadas',substances:'drogasConsumidas',events:'cronologiaEventos.fecha'}}};
 const sources=[base],selected=reference.events.filter(e=>e.date>=input.from&&e.date<=input.to);
 if(selected.length)sources.push({...base,id:'platform:pandillas:events',name:'Pandillas · entradas de cronología fechadas',role:'EVENTS',blocks:[],rows:selected.map(e=>({id:e.id,date:e.date,offence:'Actividad registrada en Pandillas: '+e.category,hour:null,area:e.area,lat:null,lng:null,topic:'PANDILLAS_ACTIVIDAD_REGISTRADA',locator:'pandillas/'+e.groupKey+'/cronologia/'+e.id})),limitations:['Se cuentan entradas de cronología del módulo, no llamadas 911 ni delitos comprobados. No se asignan a los hechos las coordenadas generales de la pandilla. La exhaustividad histórica y el municipio de cada hecho requieren revisión.'],profile:{...base.profile,received:reference.events.length,accepted:selected.length,excludedByPeriod:reference.events.length-selected.length,missingCoordinates:selected.length}});
 return {reference,sources};
}
