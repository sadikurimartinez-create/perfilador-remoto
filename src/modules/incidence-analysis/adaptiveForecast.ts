import {AnalysisError} from './model';
import type {EventRow,SourceSnapshot} from './executionTypes';
const index=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
const name=(n:number)=>Math.floor(n/12)+'-'+String(n%12+1).padStart(2,'0');
const mean=(a:number[])=>a.reduce((s,n)=>s+n,0)/a.length;
const variance=(a:number[])=>a.length>1?a.reduce((s,n)=>s+(n-mean(a))**2,0)/(a.length-1):0;
type Model='LAST_OBSERVATION'|'MOVING_MEAN_3'|'DRIFT'|'SEASONAL_NAIVE_12';
export function adaptiveForecast(source:SourceSnapshot,rows:EventRow[],from:string,to:string,start:string,months:number){
 if(rows.some(r=>r.date<from||r.date>to))throw new AnalysisError('FORECAST_HISTORY_INVALID',409);
 const counts=new Map<string,number>();for(const r of rows)counts.set(r.date.slice(0,7),(counts.get(r.date.slice(0,7))||0)+1);
 const series=[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([month,count])=>({month,count,t:index(month)})),n=series.length;
 if(!n)throw new AnalysisError('FORECAST_NO_OBSERVATIONS',409);
 const target=index(start),last=series[n-1].t;if(months<1||months>12||target<=last||target+months-1>last+12)throw new AnalysisError('FORECAST_HISTORY_INSUFFICIENT',409);
 const consecutive=series.every((p,i)=>i===0||p.t-series[i-1].t===1),models:Model[]=['LAST_OBSERVATION','MOVING_MEAN_3','DRIFT'];if(n>=24&&consecutive)models.push('SEASONAL_NAIVE_12');
 const predict=(model:Model,train:typeof series,t:number)=>{const final=train.at(-1)!;if(model==='LAST_OBSERVATION')return final.count;if(model==='MOVING_MEAN_3')return mean(train.slice(-3).map(p=>p.count));if(model==='DRIFT')return Math.max(0,final.count+(final.count-train[0].count)/Math.max(1,final.t-train[0].t)*(t-final.t));const match=train.find(p=>p.t===t-12);return match?.count??mean(train.slice(-3).map(p=>p.count));};
 const first=models.includes('SEASONAL_NAIVE_12')?Math.max(12,n-6):Math.max(3,n-12);
 const scores=models.map(model=>{const errors:number[]=[];for(let i=first;i<n;i++)errors.push(series[i].count-predict(model,series.slice(0,i),series[i].t));return {model,errors,mae:errors.length?mean(errors.map(Math.abs)):null};});
 scores.sort((a,b)=>(a.mae??Infinity)-(b.mae??Infinity)||models.indexOf(a.model)-models.indexOf(b.model));
 const selected=scores[0],validated=selected.errors.length>=6,tier=validated?'PREDICTION':'EXPLORATORY_SCENARIO';
 const values=series.map(p=>p.count),minimum=Math.min(...values),maximum=Math.max(...values);
 const output=Array.from({length:months},(_,i)=>{const month=target+i,lead=month-last,estimate=Math.max(0,predict(selected.model,series,month)),radius=1.96*Math.sqrt((Math.max(estimate,variance(selected.errors))+variance(values)/Math.max(1,n))*lead);
 return {month:name(month),estimate:Math.round(estimate*100)/100,lower:validated?Math.max(0,Math.floor(estimate-radius)):minimum,upper:validated?Math.ceil(estimate+radius):maximum,lead};});
 const missingMonths=series.length?series.at(-1)!.t-series[0].t+1-n:0;
 return {model:selected.model,rows:output,tier,holdoutMonths:selected.errors.length,trainingMonths:Math.min(first,n),observedMonths:n,missingMonths,mae:selected.mae,models:scores.map(s=>({model:s.model,mae:s.mae})),seasonalMae:scores.find(s=>s.model==='SEASONAL_NAIVE_12')?.mae??null,movingMae:scores.find(s=>s.model==='MOVING_MEAN_3')?.mae??null,intervalLevel:validated?0.95:null,
 limitation:validated?'Banda aproximada de nivel nominal 95 %, condicionada al modelo y a la continuidad de registro. No está calibrada como probabilidad real y no cuantifica subregistro. Evaluación retrospectiva sobre '+selected.errors.length+' observaciones. Meses ausentes no imputados como cero.':'Escenario exploratorio de continuidad con '+n+' observaciones mensuales y validación insuficiente. El rango corresponde a mínimos y máximos observados; no es un intervalo predictivo con probabilidad calibrada.'};
}

export function adaptiveTemporalAnomalies(source:SourceSnapshot){
 const counts=new Map<string,number>();for(const row of source.rows)counts.set(row.date.slice(0,7),(counts.get(row.date.slice(0,7))||0)+1);
 const values=[...counts].sort(([a],[b])=>a.localeCompare(b));if(values.length<4)throw new AnalysisError('MINING_HISTORY_REQUIRED',409);
 const median=(a:number[])=>{const s=[...a].sort((x,y)=>x-y),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;};
 return values.slice(3).map(([month,observed],i)=>{const history=values.slice(Math.max(0,i+3-12),i+3).map(([,n])=>n),baseline=median(history),mad=median(history.map(n=>Math.abs(n-baseline))),score=(observed-baseline)/Math.max(1,1.4826*mad,Math.sqrt(mean(history)));return {month,observed,baseline,mad,score,historyMonths:history.length,flag:Math.abs(score)>3?'CAMBIO_ATIPICO_DESCRIPTIVO':'SIN_ALERTA_DESCRIPTIVA'};});
}
