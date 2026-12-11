import {presentActuationText,isRoutine911Notice,isFalsePandillasAbsence} from './editorialPolicy';
export function actuationSummary(text:string,observations:string[]=[]){
 const marker=text.indexOf('ESPECIFICACIÓN QUE SE EJECUTARÁ');
 const summary=presentActuationText((marker<0?text:text.slice(0,marker)).trim());
 const missing=observations.filter(item=>!isRoutine911Notice(item)&&!isFalsePandillasAbsence(item)&&!summary.includes(item));
 return summary+(missing.length?'\n\nAntes de confirmar la entrega:\n'+missing.map(item=>'• '+item).join('\n'):'');
}
