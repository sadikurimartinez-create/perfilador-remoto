import {selectableReportGangs,type ReportGangOption} from './pandillasReportGangSelection';
/** Album focus belongs to the report selection, never to a separate dossier editor. */
export function reportAlbumSelection(gangs:readonly ReportGangOption[],names:readonly string[],preferredId:string){
 const eligible=selectableReportGangs(gangs);
 const options=names.length?eligible.filter(g=>names.includes(g.nombre)):eligible;
 const preferred=options.find(g=>g.id===preferredId);
 return {options,gangId:preferred?.id??(names.length?options[0]?.id:'')??''};
}
