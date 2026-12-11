import 'server-only';
import {createCanvas} from '@napi-rs/canvas';
import {deserializeCanonicalGeographyFromFirestore} from '@/utils/canonicalProjectGeography';
import {buildExecutiveCanonicalTerritorialMapSpec} from '@/utils/executiveCanonicalTerritorialMap';
import {sanitizeInstitutionalWaText} from '@/utils/multisourceAnalyticalSafety';
import {assertAnalyticalSafe} from '@/utils/cleanAnalyticalBundle';
import {ACCESS_CLASSIFICATIONS,type AccessClassification} from '@/utils/documentGovernance';
import {inventories,type Backing,type Edition,type Visual} from '@/types/doctrinalProductPackage';
import type {ExploitationOutput} from '@/types/intelligenceExploitation';
import type {IntelligenceTasking} from '@/types/intelligenceTasking';
import type {WaInstitutionalBacking,WaOriginRecord} from '@/types/wa5InstitutionalCuration';
import type {MultisourceRegistry} from '@/types/multisourceAnalyticalAssembly';

const safe=(value:string)=>sanitizeInstitutionalWaText(value,4)
  .replace(/\b\d{1,5}\s+(?:calle|avenida|av\.|privada|andador)\b[^.;,\n]*/gi,'[REDACTED_PII]')
  .replace(/\b(?:a las|hacia las)\s+\d{1,2}:\d{2}\b/gi,'en horario por verificar');
function sanitizedOutput(output:ExploitationOutput):ExploitationOutput {
  const visit=(value:unknown):unknown=>typeof value==='string'?safe(value):Array.isArray(value)?value.map(visit):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,visit(item)])):value;
  const copy=visit(output) as ExploitationOutput;
  assertAnalyticalSafe(copy);
  if(copy.nivel_confianza.level==='ALTO')throw Error('WA5_V1_INDEPENDENCE_NOT_PROVEN');
  return copy;
}
async function rectorMap(raw:unknown):Promise<Visual>{
  const geography=deserializeCanonicalGeographyFromFirestore(raw as Parameters<typeof deserializeCanonicalGeographyFromFirestore>[0]);
  if(!geography||geography.validationStatus!=='VALID')throw Error('WA5_V1_GEOGRAPHY_INVALID');
  const spec=buildExecutiveCanonicalTerritorialMapSpec(geography);
  const points=spec.paths.flat().length?spec.paths.flat():spec.markers;
  const unique=points.filter((p,i,a)=>a.findIndex(q=>q.lat===p.lat&&q.lng===p.lng)===i);
  if(unique.length<1)throw Error('WA5_V1_MAP_NODE_LIMIT');
  // Keep the full canonical geometry visible; number at most five of its real
  // vertices. A polygon with many vertices is not invalid merely for that reason.
  const numbered=unique.length<=5?unique:Array.from({length:5},(_,i)=>unique[Math.round(i*(unique.length-1)/4)]);
  const width=900,height=620,canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
  ctx.fillStyle='#f7f9fc';ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#d5deeb';ctx.lineWidth=1;
  for(let x=70;x<width;x+=95){ctx.beginPath();ctx.moveTo(x,60);ctx.lineTo(x,height-60);ctx.stroke();}
  for(let y=60;y<height;y+=80){ctx.beginPath();ctx.moveTo(70,y);ctx.lineTo(width-70,y);ctx.stroke();}
  const minLat=Math.min(...unique.map(p=>p.lat)),maxLat=Math.max(...unique.map(p=>p.lat));
  const minLng=Math.min(...unique.map(p=>p.lng)),maxLng=Math.max(...unique.map(p=>p.lng));
  const x=(lng:number)=>110+(lng-minLng)/Math.max(maxLng-minLng,0.00001)*680;
  const y=(lat:number)=>510-(lat-minLat)/Math.max(maxLat-minLat,0.00001)*400;
  ctx.strokeStyle='#18547d';ctx.lineWidth=5;
  for(const path of spec.paths){if(!path.length)continue;ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(x(p.lng),y(p.lat)):ctx.moveTo(x(p.lng),y(p.lat)));ctx.stroke();}
  ctx.font='bold 25px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  numbered.forEach((p,i)=>{ctx.fillStyle='#254ec2';ctx.beginPath();ctx.arc(x(p.lng),y(p.lat),19,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffffff';ctx.fillText(String(i+1),x(p.lng),y(p.lat));});
  ctx.fillStyle='#16324d';ctx.textAlign='left';ctx.font='20px Arial';ctx.fillText('Geografía canónica del expediente · sin capa de calles',65,32);
  const png=Buffer.from(await canvas.encode('png')).toString('base64');
  return {kind:'RECTOR',caption:'Geografía rectora confirmada. Los números identifican únicamente vértices o puntos canónicos; no representan hechos WA.',png,derivativeApproved:true,
    nodes:numbered.map((_,i)=>`${i+1} Punto canónico ${i+1}`)};
}

export async function buildWa5DoctrinalEdition(input:{projectId:string;analysisRef:string;output:ExploitationOutput;tasking:IntelligenceTasking;
  project:Record<string,unknown>;author:string;classification:string;audience:string;registry:MultisourceRegistry;backing:WaInstitutionalBacking;date:string;version:number}):Promise<{edition:Edition;backing:Backing}> {
  if(!ACCESS_CLASSIFICATIONS.includes(input.classification as AccessClassification)||input.audience!==input.tasking.payload.audience_destination.unit||
     input.registry.project_id!==input.projectId||input.backing.project_id!==input.projectId||
     input.backing.binding.tasking_sha256!==input.tasking.content_sha256||input.backing.prepared.tasking.content_sha256!==input.tasking.content_sha256)
    throw Error('WA5_V1_EDITION_BINDING_INVALID');
  const output=sanitizedOutput(input.output),map=await rectorMap(input.project.canonicalGeography);
  if(!Number.isSafeInteger(input.version)||input.version<1)throw Error('WA5_V1_EDITION_VERSION_INVALID');
  const binding={project:input.projectId,analysis:input.analysisRef,version:input.version,tasking:input.tasking.tasking_id,taskingVersion:input.tasking.version,
    geography:input.tasking.bindings.geography_id,geographyVersion:input.tasking.version};
  const admitted=new Map(input.backing.pipeline.admitted.map(row=>['WA5:'+row.id,row]));
  const premiseByRef=new Map<string,typeof output.premisas_e_inferencias[number]>();
  for(const premise of output.premisas_e_inferencias)for(const ref of premise.evidence_refs){if(!admitted.has(ref))throw Error('WA5_V1_UNBACKED_PREMISE');if(!premiseByRef.has(ref))premiseByRef.set(ref,premise);}
  if(!premiseByRef.size)throw Error('WA5_V1_EDITORIAL_INSUFFICIENCY');
  const sections=[...premiseByRef].map(([ref,premise],index)=>{const row=admitted.get(ref)!;return{
    title:`Lectura operativa ${index+1}`,reading:`${safe(premise.text)}. Reporte operativo WA no validado; requiere contraste independiente. Referencia ${ref}.`,
    source:'WA5 · REPORTE_OPERATIVO_WA_NO_VALIDADO',date:row.observation.occurred_on??input.date,ref,
    visuals:index===0?[map]:[],metrics:[],denue:[],
  };});
  const actions=(Object.entries(output.recomendaciones) as [keyof ExploitationOutput['recomendaciones'],ExploitationOutput['recomendaciones']['policial']][])
    .flatMap(([group,items])=>items.map((_,index)=>({group,index}))).slice(0,3);
  const rawOriginals=input.backing.prepared.receipt.doc_b.included_records;
  if(!Array.isArray(rawOriginals))throw Error('WA5_V1_BACKING_INVALID');
  const originals=rawOriginals as unknown as WaOriginRecord[];
  const handling=Math.max(4,...originals.map(row=>Number(row.effective_handling_code)||4));
  if(handling>4)throw Error('WA5_V1_HANDLING5_AUTHORIZATION_REQUIRED');
  const edition:Edition={binding,identity:{institution:'CEIPOL',folio:String(input.project.numeroExpediente??''),date:input.date,author:input.author,
    classification:input.classification as AccessClassification,handling,audience:input.audience},objective:safe(input.tasking.payload.question),output,actions,sections};
  const rows=Object.fromEntries(inventories.map(name=>[name,[] as {ref:string;detail:string}[]])) as Backing['sections'];
  for(const [ref] of premiseByRef){const id=ref.slice(4),original=originals.find(row=>row.report_id===id);
    if(!original)throw Error('WA5_V1_ORIGINAL_NOT_CUSTODIED');
    rows.inventarios.push({ref,detail:`Clase REPORTE_OPERATIVO_WA_NO_VALIDADO. Grupo ${original.group_id}. Texto original: ${original.original_text}`});
    rows.evaluaciones.push({ref,detail:JSON.stringify(input.backing.prepared.decisions.find(d=>d.report_id===id)?.decision??null)});
    rows.huellas.push({ref,detail:`SHA-256 original: ${input.backing.pipeline.admitted.find(r=>r.id===id)?.original_sha256}`});
  }
  rows.universos.push({ref:input.registry.common_annex_ref,detail:`Universo WA admitido: ${input.backing.pipeline.admitted.length}.`});
  rows.exclusiones.push({ref:input.backing.prepared.receipt.doc_a.technical_annex_ref,detail:JSON.stringify(input.backing.pipeline.excluded_counts)});
  for(const excluded of input.backing.prepared.receipt.doc_b.excluded_records as any[])
    rows.exclusiones.push({ref:`wa5-report:${excluded.report_id}`,detail:`Motivos ${JSON.stringify(excluded.exclusion_codes??[])}; original bajo custodia: ${excluded.original_text}`});
  rows.procedencia.push({ref:input.backing.prepared.receipt.doc_a.technical_annex_ref,detail:JSON.stringify(input.backing.prepared.receipt.doc_b.source_groups)});
  rows.catalogos.push({ref:input.tasking.tasking_id,detail:'Tasking confirmado, ámbito y filtros de origen conservados bajo custodia.'});
  rows.custodia.push({ref:input.registry.common_annex_ref,detail:`Registro técnico privado ${input.registry.export_id}; acceso restringido a custodios.`});
  rows.huellas.push({ref:input.registry.common_annex_ref,detail:`SHA-256 del paquete: ${input.registry.package_sha256}; SHA-256 del respaldo común: ${input.registry.common_sha256}.`});
  return {edition,backing:{binding,sections:rows}};
}
