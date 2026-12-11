import type {ExecutiveGeointTechnicalAnnexSection} from './executiveGeointTechnicalAnnexModel';
import type {CensusGrowthScenario} from './censusAnnualGrowth';
export function compactCensusFigure(value:string):string {
 const text=value.replace(/ · .*$/,'');
 if(text==='NO DISPONIBLE')return 'Sin dato';
 if(/^Al menos /.test(text))return text.replace(/^Al menos /,'Aproximado: al menos ');
 if(/^Aprox\. /.test(text))return text.replace(/^Aprox\. /,'Aproximado: ');
 return /^\d/.test(text)?'Aproximado: '+text:text;
}

/** Print projection only. The complete source tables remain in the archived model. */
export function institutionalDecisionSummary(section:ExecutiveGeointTechnicalAnnexSection,growthScenario?:CensusGrowthScenario):ExecutiveGeointTechnicalAnnexSection {
 if(section.sectionId==='sources-limitations')return {...section,content:[...section.content.filter(text=>!/Intercensal|Contexto municipal 2025/i.test(text)).map(text=>growthScenario&&text.startsWith('No se dispone de un estimador temporal validado')?'La estimación temporal es un escenario ilustrativo con tasa histórica municipal, separado del perfil censal 2020. No certifica la población exacta del área ni un margen de confianza.':text),...(growthScenario?[`INEGI. Principales resultados del Censo de Población y Vivienda 2020. Aguascalientes. Tasas municipales ${growthScenario.ratePeriod}, página 6. ${growthScenario.rateSource}`]:[])]};
 if(section.sectionId==='territorial-sources'&&!section.records.length&&!section.facts.length&&!section.tables.length&&section.content.every(text=>/^INEGI DENUE:/.test(text)))return {...section,content:[]};
 if(section.sectionId==='scince'){
  const profile=section.tables.filter(t=>/^(Población|Viviendas|Características de las viviendas)/.test(t.headers[0]||''));
  const selected=profile.flatMap(t=>t.rows).map(r=>r.map(String)).filter(r=>!/(horquilla|total de referencia|piso de tierra|uso temporal)/i.test(r[0]));
  const labels:Record<string,string>={'Población de las manzanas consultadas · total de referencia':'Población del entorno','Población total':'Población del entorno'};
  const clean=(v:string)=>v==='NO DISPONIBLE'?'Sin dato':/^Al menos /.test(v)?'Aproximado: al menos '+v.replace(/^Al menos /,'').replace(/ · .*$/,''):/^(Aprox\.|Aproximado)/.test(v)?v.replace(/^Aprox\. /,'Aproximado: ').replace(/ · .*$/,''):/^\d/.test(v)?'Aproximado: '+v:v;
  // Preserve a single population headline, instead of printing range and total twice.
  const population=profile.flatMap(t=>t.rows).map(r=>r.map(String)).find(r=>/total de referencia/.test(r[0]));
  if(population)selected.unshift(population);
  const rows=selected.map(r=>[labels[r[0]]||r[0],clean(r[1])]);
  const urban=section.tables.filter(t=>/^Características del entorno urbano/.test(t.headers[0]||''));
  const urbanLabel=(value:unknown)=>{const s=String(value).replace(/^Disponibilidad de |^Presencia de /,'').replace(/ en las vialidades de la manzana| en la manzana/g,'');return s.charAt(0).toUpperCase()+s.slice(1);};
  if(!profile.length&&!urban.length)return section;
  const scenario=section.censusGrowthScenario;
  return {...section,title:'POBLACIÓN, VIVIENDA Y ENTORNO',facts:[],records:[],content:[
   ...(scenario?[`Población aproximada del entorno a ${scenario.targetDate}: ${scenario.approximatePopulation.toLocaleString('es-MX')} personas. Escenario con tasa histórica municipal de ${scenario.annualPercent.toLocaleString('es-MX')} % anual (${scenario.municipalityName}, 2010–2020).`,
    'Cálculo: Censo 2020 × (1 + tasa anual)^años. Supone crecimiento similar al municipal; no es una proyección oficial ni un conteo exacto del área. No se dispone de un margen de error estadístico validado. Fuente de la tasa: INEGI, Censo 2020, Aguascalientes, página 6.']:[]),
  ],tables:[...(rows.length?[{headers:['Cuadro 1. Población y vivienda · 2020','Cifra de referencia'],rows}]:[]),...urban.map(t=>({...t,headers:['Cuadro 2. Entorno urbano · 2020',...t.headers.slice(1)],rows:t.rows.map(r=>[urbanLabel(r[0]),...r.slice(1).map(v=>String(v)+' aprox.')])}))]};
 }
 if(section.sectionId==='denue'){
  const activity=section.tables.find(t=>t.headers[0]==='Actividad económica reportada');
  if(!activity)return section;
  const total=activity?.rows.find(r=>r[0]==='Total de establecimientos');
  return {...section,title:'ACTIVIDAD ECONÓMICA DEL ENTORNO',facts:[],records:[],tables:[],content:[
   ...(total?[`DENUE registra ${total[1]} establecimientos en el entorno consultado. El gráfico muestra las actividades más frecuentes; las restantes se agrupan como otras actividades.`]:['No hay establecimientos con información publicable en la consulta.']),
   'Esta información ayuda a reconocer los servicios y la actividad cotidiana del entorno. No mide afluencia, empleo ni riesgo delictivo. Fuente: INEGI, DENUE; conteo de establecimientos registrados, no estimación de población.',
  ]};
 }
 return section;
}
