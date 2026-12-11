import 'server-only';
import {createHash} from 'crypto';
import {createPandillasReportPreparationService} from './pandillasReportPreparationService';
import type {ReportPreparationView} from '@/modules/pandillas/pandillasReportPreparationContract';
import {parsePandillasReportPlan,type PandillasReportPlan} from '@/modules/pandillas/pandillasReportPlan';
import {reportContextId,parseReportGangIds} from '@/modules/pandillas/pandillasReportDraftContract';
import {calculateTerritorySweepEnvelope,type ReportTerritoryGeometry,type TerritorySweepEnvelope} from '@/modules/pandillas/pandillasTerritoryGeometry';
import {territoryReviewDrawing} from '@/modules/pandillas/pandillasTerritoryReviewDrawing';
/** Internal server context only. Its resolver must read current grants, custody,
 * saved draft and documentary geometry admission; never deserialize this from HTTP. */
interface PlateScope{
 actorId:string;projectId:string;draftVersion:number;snapshotKey:string;plan:PandillasReportPlan;
 gangs:Array<{id:string;name:string;color:string}>;
 territories:Array<{referenceId:string;cvegeo:string;municipalityCode:string;name:string;gangIds:string[];
  datasetVersionId:string;geometryFingerprint:string;admissionReference:string;sourceReference:string;
  geometry:ReportTerritoryGeometry;envelope:TerritorySweepEnvelope}>;
}
type Resolution={status:'BLOCKED';preparation:ReportPreparationView}|{status:'READY';scope:PlateScope};
const canonical=(v:any):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const label=(v:unknown,max=300):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
/** No live resolver exists yet; the default path always returns preparation blockers.
 * This module cannot approve territories, dispatch acquisitions, persist or publish. */
export function createPandillasReportTerritoryPlateService(overrides:Partial<{
 resolve:(token:unknown,projectId:string,version:number)=>Promise<Resolution>;
 revalidate:(token:unknown,scope:PlateScope)=>Promise<void>;
 now:()=>string;
}>={}){
 const preparation=createPandillasReportPreparationService();
 const deps={resolve:async(token:unknown,projectId:string,version:number):Promise<Resolution>=>({status:'BLOCKED',preparation:await preparation.prepare(token,projectId,version)}),
  revalidate:async(_token:unknown,_scope:PlateScope)=>{throw Error('REPORT_PLATE_ADMISSION_REQUIRED');},now:()=>new Date().toISOString(),...overrides};
 return {async generate(token:unknown,projectId:string,version:number,signal?:AbortSignal){
  if(!reportContextId(projectId)||!Number.isSafeInteger(version)||version<1)throw Error('REPORT_PLATE_INVALID');
  const cancelled=()=>{if(signal?.aborted)throw Error('REPORT_PLATE_CANCELLED');};cancelled();
  const resolution=await deps.resolve(token,projectId,version);cancelled();
  if(resolution.status==='BLOCKED')return {status:'BLOCKED' as const,artifactsGenerated:0 as const,preparation:resolution.preparation};
  const scope=structuredClone(resolution.scope),plan=parsePandillasReportPlan(scope.plan);
  const invalid=():never=>{throw Error('REPORT_PLATE_SCOPE_INVALID');};
  if(scope.projectId!==projectId||scope.draftVersion!==version||!reportContextId(scope.actorId)||!/^[a-f0-9]{64}$/.test(scope.snapshotKey)
   ||!plan.selectedMaps.includes('territory')||!Array.isArray(scope.gangs)||!scope.gangs.length||scope.gangs.length>20
   ||!Array.isArray(scope.territories)||!scope.territories.length||scope.territories.length>20)return invalid();
  const ids=parseReportGangIds(scope.gangs.map(g=>g.id)),refs=new Set<string>(),covered=new Set<string>();
  for(const g of scope.gangs)if(!label(g.name,160)||!/^#[a-f0-9]{6}$/i.test(g.color))return invalid();
  for(const t of scope.territories){
   if(!reportContextId(t.referenceId)||refs.has(t.referenceId)||!/^01[0-9]{11}$/.test(t.cvegeo)||t.municipalityCode!==t.cvegeo.slice(2,5)
    ||!label(t.name)||!reportContextId(t.datasetVersionId)||!label(t.admissionReference)||!label(t.sourceReference)
    ||!Array.isArray(t.gangIds)||!t.gangIds.length||new Set(t.gangIds).size!==t.gangIds.length||t.gangIds.some(id=>!ids.includes(id))
    ||t.geometryFingerprint!==sha(canonical(t.geometry)))return invalid();
   refs.add(t.referenceId);t.gangIds.forEach(id=>covered.add(id));
   const envelope=calculateTerritorySweepEnvelope(t.geometry,{interiorReference:t.envelope?.center});
   if(canonical(envelope)!==canonical(t.envelope))return invalid();
  }
  if(ids.some(id=>!covered.has(id)))return invalid();
  await deps.revalidate(token,structuredClone(scope));cancelled();
  const drawing=territoryReviewDrawing(scope.territories.map(t=>({id:t.referenceId,geometry:t.geometry,envelope:t.envelope})));
  const generatedAt=deps.now();if(!Number.isFinite(Date.parse(generatedAt)))return invalid();
  const colors=(gangIds:string[])=>gangIds.map(id=>scope.gangs.find(g=>g.id===id)!.color);
  const defs=scope.territories.map((t,i)=>{const c=colors(t.gangIds);return c.length>1?`<pattern id="shared-${i}" patternUnits="userSpaceOnUse" width="${c.length*8}" height="8">${c.map((color,j)=>`<rect x="${j*8}" width="8" height="8" fill="${color}"/>`).join('')}</pattern>`:'';}).join('');
  const shapes=drawing.map((d,i)=>{const t=scope.territories[i],c=colors(t.gangIds),fill=c.length>1?`url(#shared-${i})`:c[0];return `<g><title>${xml(t.name+' · '+t.cvegeo)}</title>${d.paths.map(p=>`<path d="${p}" fill="${fill}" fill-opacity="0.3" fill-rule="evenodd" stroke="${c[0]}" stroke-width="1.5"/>`).join('')}<ellipse cx="${d.center.x}" cy="${d.center.y}" rx="${d.circle.rx}" ry="${d.circle.ry}" fill="none" stroke="${c[0]}" stroke-dasharray="5 4"/><circle cx="${d.center.x}" cy="${d.center.y}" r="3" fill="${c[0]}"/></g>`;}).join('');
  const h=720+scope.gangs.length*20+scope.territories.length*20;
  const text=(x:number,y:number,s:string)=>`<text x="${x}" y="${y}" font-family="sans-serif" font-size="12">${xml(s)}</text>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Lámina territorial en borrador" viewBox="0 0 1000 ${h}"><title>Lámina territorial · borrador para revisión</title><rect width="1000" height="${h}" fill="white"/><defs>${defs}</defs>${text(30,30,'BORRADOR · TERRITORIOS Y RADIOS · NO CERTIFICADO')}${text(30,52,`Proyecto ${projectId} · versión ${version} · ${generatedAt}`)}${text(30,74,`Periodo solicitado: ${plan.startDate} a ${plan.endDate}. No es fecha de la cartografía.`)}<g transform="translate(90 90)"><rect width="800" height="480" fill="#f1f5f9"/>${shapes}</g>${text(30,600,'Esquema sin mapa base. Proyección local aproximada; no usar para medir distancias.')}${text(30,620,'Polígonos completos; círculos conservadores incluyen áreas externas. Punto: centro del radio.')}${text(30,640,'Colores: pandillas. Rayado: referencia compartida, no acredita convivencia o control territorial.')}${scope.gangs.map((g,i)=>`<rect x="30" y="${660+i*20}" width="12" height="12" fill="${g.color}"/>${text(50,671+i*20,g.name.slice(0,110))}`).join('')}${scope.territories.map((t,i)=>text(30,700+scope.gangs.length*20+i*20,`${t.cvegeo} · ${t.name.slice(0,55)} · ${t.datasetVersionId.slice(0,65)} · radio ${t.envelope.radiusMeters} m`)).join('')}</svg>`;
  if(Buffer.byteLength(svg)>2*1024*1024)throw Error('REPORT_PLATE_SIZE_LIMIT');
  await deps.revalidate(token,structuredClone(scope));cancelled();
  return {status:'DRAFT_REQUIRES_REVIEW' as const,artifactsGenerated:1 as const,mimeType:'image/svg+xml' as const,svg,sha256:sha(svg),byteLength:Buffer.byteLength(svg),
   projectId,draftVersion:version,snapshotKey:scope.snapshotKey,generatedAt,mapId:'territory' as const,certified:false as const,publicationAllowed:false as const,canInclude:false as const,
   manifest:{projection:'LOCAL_APPROXIMATE_SCHEMATIC',baseMapUsed:false,gangs:scope.gangs,territories:scope.territories.map(({geometry,envelope,...t})=>({...t,center:envelope.center,radiusMeters:envelope.radiusMeters,partCount:envelope.partCount,holeCount:envelope.holeCount})),
    limitations:['No acredita presencia, control o responsabilidad de una pandilla.','La autorización territorial no sustituye la revisión e inclusión documental.','Nombres y versiones pueden abreviarse en la lámina; el manifiesto conserva sus valores completos.']}};
 }};
}
