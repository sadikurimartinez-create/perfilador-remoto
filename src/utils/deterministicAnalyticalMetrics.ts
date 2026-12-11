import 'server-only';
import type { MultisourcePackage } from '@/types/multisourceAnalyticalAssembly';
import { checkedPackage, analyticalProfiles } from './intelligenceExploitationContract';
export function deterministicAnalyticalMetrics(value:MultisourcePackage){
 const p=checkedPackage(value);
 return {by_source:p.source_ledger.map(l=>{
  const s=p.bundle.quantitative_summaries.find(x=>x.source===l.source);
  return {source:l.source,unit:l.counting_unit,state:l.state,acquired:s?.acquired??null,admitted:s?.admitted??null,excluded:s?.excluded??null,coverage:s?.coverage??'UNKNOWN',
   admission_ratio:s&&s.acquired>0?s.admitted/s.acquired:null};
 }),profiles:analyticalProfiles(p),limitations:['No se suman universos heterogéneos.','Ausencia de datos no acredita ausencia de hechos.','Horas desconocidas o 00:00 no corroboradas no aportan al denominador horario; se conservan los agregados de origen.']};
}
