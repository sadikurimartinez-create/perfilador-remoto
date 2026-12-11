import {parseReportGangIds} from './pandillasReportDraftContract';
export interface ReportGangOption {id?:string;nombre:string;coloniasAsociadas?:readonly string[]}
export function selectableReportGangs(gangs:readonly ReportGangOption[]) {
  const names=new Map<string,number>(),ids=new Map<string,number>();
  for(const gang of gangs){names.set(gang.nombre,(names.get(gang.nombre)??0)+1);if(gang.id)ids.set(gang.id,(ids.get(gang.id)??0)+1);}
  return gangs.filter(gang=>gang.id&&/^[A-Za-z0-9_-]{1,1500}$/.test(gang.id)&&!gang.id.startsWith('static-gang-')
    &&names.get(gang.nombre)===1&&ids.get(gang.id)===1);
}
export function reportGangIdsFromNames(names:readonly string[],gangs:readonly ReportGangOption[]):string[] {
  const selectable=selectableReportGangs(gangs);
  if(new Set(names).size!==names.length)throw Error('REPORT_DRAFT_SELECTION_UNAVAILABLE');
  const ids=names.map(name=>{const gang=selectable.find(gang=>gang.nombre===name);
    if(!gang?.id)throw Error('REPORT_DRAFT_SELECTION_UNAVAILABLE');return gang.id;});
  return parseReportGangIds(ids);
}
export function reportGangNamesFromIds(ids:unknown,gangs:readonly ReportGangOption[]):string[] {
  const selectable=selectableReportGangs(gangs);
  return parseReportGangIds(ids).map(id=>{const gang=selectable.find(gang=>gang.id===id);
    if(!gang)throw Error('REPORT_DRAFT_SELECTION_UNAVAILABLE');return gang.nombre;});
}
