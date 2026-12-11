import 'server-only';
import {createPandillasIncidenceCrossService} from './pandillasIncidenceCrossService';
import {EMERGENCY_GROUPS,queryPandillasEmergencyCross,type EmergencyGroup} from './pandillasIncidenceCrossRepository';
import {parseIncidenceCrossRequest} from '@/modules/pandillas/incidenceCross';
export function parseEmergencyContextInput(input:unknown){
 const v=input as {request:unknown;group:EmergencyGroup};
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join()!=='group,request'||!EMERGENCY_GROUPS.includes(v.group))throw Error('INCIDENCE_CROSS_INVALID');
 return {request:parseIncidenceCrossRequest(v.request),group:v.group};
}
export function createPandillasEmergencyContextService(overrides:Parameters<typeof createPandillasIncidenceCrossService>[0]={}){
 return {async query(token:unknown,input:unknown){
  const {request,group}=parseEmergencyContextInput(input);
  const service=createPandillasIncidenceCrossService({...overrides,query:overrides.query??((r,t)=>queryPandillasEmergencyCross(r,t,group))});
  const result=await service.query(token,request);
  if(result.statistics&&(result.statistics.points.length||result.statistics.grid.length))throw Error('EMERGENCY_CONTEXT_DETAIL_REJECTED');
  return {...result,pointsTruncated:false,gridTruncated:false,sampleLimit:0,gridLimit:0,emergencyContext:{version:'EMERGENCY_CONTEXT_V1' as const,group,channelWeight:'EQUAL' as const,detail:'AGGREGATE_ONLY' as const},limitations:[...result.limitations,
   '911 y 089 reciben el mismo peso analítico; el canal se conserva como procedencia cuando está explícito.',
   'Solo se consultan registros con geometría utilizable; el inventario de la fuente conserva aparte los registros solo estadísticos.',
   'No se devuelven puntos ni celdas domiciliarias de los reportes. Las categorías originales se presentan separadas.'
  ]};
 }};
}
