import type {PersistedDenuePoi} from '@/utils/institutionalStructuredPersistence';
export async function loadPerfiladorDenueContext(projectId:string){
 const pois:PersistedDenuePoi[]=[];let contextRef:any=null,stale=false,first=true;
 for(let offset=0;;offset+=250){
  if(offset>20000)throw Error('DENUE_CONTEXT_CAPACITY_EXCEEDED');
  const response=await fetch('/api/perfilador/denue?projectId='+encodeURIComponent(projectId)+'&offset='+offset,{cache:'no-store'});
  const data=await response.json();if(!response.ok||!Array.isArray(data.pois))throw Error(data.error||'No se pudo cargar el contexto DENUE completo.');
  if(!first&&data.contextRef?.contextId!==contextRef?.contextId)throw Error('El contexto DENUE cambió durante la lectura. Vuelve a abrirlo.');
  first=false;contextRef=data.contextRef;stale=data.stale===true;pois.push(...data.pois);
  if(!data.hasMore){if(pois.length!==data.total)throw Error('DENUE_CONTEXT_INCOMPLETE');return {pois,contextRef,stale};}
  if(data.pois.length!==250)throw Error('DENUE_CONTEXT_INCOMPLETE');
 }
}
