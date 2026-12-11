import type {ExecutionSpec,SourceSnapshot} from './executionTypes';

export function relationshipSources(sources:SourceSnapshot[],spec:ExecutionSpec){
 if(spec.crossing!=='MONTH_OFFENCE')return [];
 const selected=spec.relationshipSourceIds===undefined?null:new Set(spec.relationshipSourceIds);
 return sources.filter(source=>source.role==='EVENTS'&&!source.duplicateOf&&(!selected||selected.has(source.id)));
}
const pearson=(a:number[],b:number[])=>{const am=a.reduce((s,n)=>s+n,0)/a.length,bm=b.reduce((s,n)=>s+n,0)/b.length;let cov=0,va=0,vb=0;for(let i=0;i<a.length;i++){cov+=(a[i]-am)*(b[i]-bm);va+=(a[i]-am)**2;vb+=(b[i]-bm)**2;}return va&&vb?cov/Math.sqrt(va*vb):null;};
function seeded(text:string){let seed=2166136261;for(const c of text)seed=Math.imul(seed^c.charCodeAt(0),16777619);return()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};}
export function temporalRelationships(sources:SourceSnapshot[]){
 const numeric=sources.filter(s=>s.role==='EVENTS'&&!s.duplicateOf&&s.rows.length),result=[];if(numeric.length>40)return {pairs:[],limitation:'Selecciona hasta 40 fuentes numéricas con datos para evaluar relaciones sin truncar pares.'};
 const counts=numeric.map(source=>{const values=new Map<string,number>();for(const row of source.rows){const month=row.date.slice(0,7);values.set(month,(values.get(month)||0)+1);}return values;});
 for(let i=0;i<numeric.length;i++)for(let j=i+1;j<numeric.length;j++){
  const months=[...counts[i].keys()].filter(month=>counts[j].has(month)).sort(),a=months.map(month=>counts[i].get(month)!),b=months.map(month=>counts[j].get(month)!),r=months.length>=3?pearson(a,b):null;
  let lower:number|null=null,upper:number|null=null;
  if(r!==null&&months.length>=6){const random=seeded(numeric[i].id+'|'+numeric[j].id+'|'+months.join()),length=Math.ceil(Math.sqrt(months.length)),samples:number[]=[];
   for(let draw=0;draw<399;draw++){const indexes:number[]=[];while(indexes.length<months.length){const start=Math.floor(random()*months.length);for(let k=0;k<length&&indexes.length<months.length;k++)indexes.push((start+k)%months.length);}const value=pearson(indexes.map(k=>a[k]),indexes.map(k=>b[k]));if(value!==null)samples.push(value);}
   samples.sort((x,y)=>x-y);if(samples.length){lower=samples[Math.floor(samples.length*0.025)];upper=samples[Math.min(samples.length-1,Math.floor(samples.length*0.975))];}
  }
  result.push({sourceA:numeric[i].id,sourceB:numeric[j].id,months:months.length,from:months[0]||null,to:months.at(-1)||null,correlation:r,lower,upper,interpretation:r===null?'No estimable por pocos periodos compartidos o serie constante.':months.length<6?'Asociación exploratoria; insuficiente para intervalo.':'Asociación temporal descriptiva; intervalo orientativo por remuestreo circular en bloques. No demuestra causalidad ni identidad de reportes.'});
 }
 return {pairs:result,limitation:'Se comparan únicamente meses observados en ambas fuentes, sin rellenar faltantes con ceros. Los intervalos por bloques son exploratorios y pueden ser inestables con series cortas; no se realizan pruebas causales ni clasificación de personas.'};
}
export function spatialRelationships(sources:SourceSnapshot[],cellMeters:number){
 const located=sources.filter(s=>s.role==='EVENTS'&&!s.duplicateOf&&s.rows.some(r=>r.lat!==null&&r.lng!==null));if(located.length>40)return [];
 let latitude=0,n=0;for(const s of located)for(const r of s.rows)if(r.lat!==null&&r.lng!==null){latitude+=r.lat;n++;}latitude=n?latitude/n:0;const cos=Math.cos(latitude*Math.PI/180);
 const grids=located.map(s=>{const cells=new Map<string,number>();for(const r of s.rows)if(r.lat!==null&&r.lng!==null){const key=Math.floor(r.lng*111320*cos/cellMeters)+':'+Math.floor(r.lat*111320/cellMeters);cells.set(key,(cells.get(key)||0)+1);}return cells;});
 const pairs=[];for(let i=0;i<located.length;i++)for(let j=i+1;j<located.length;j++){const a=new Set(grids[i].keys()),b=new Set(grids[j].keys()),intersection=[...a].filter(key=>b.has(key)).length,union=new Set([...a,...b]).size;pairs.push({sourceA:located[i].id,sourceB:located[j].id,cellMeters,referenceLatitude:latitude,sharedCells:intersection,unionCells:union,jaccard:union?intersection/union:null});}return pairs;
}
