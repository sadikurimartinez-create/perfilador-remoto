import type {ScinceDocumentContext} from './scinceDocumentContext';
import {scinceReferenceTotals} from './scinceReferenceTotals';
const SOURCE='https://www.inegi.org.mx/contenidos/productos/prod_serv/contenidos/espanol/bvinegi/productos/nueva_estruc/702825198077.pdf';
/** Published municipal rates, rounded to one decimal by INEGI, printed page 6.
 * Only the 2010–2020 census comparison is used. Never EIC or an assumed national rate. */
const rates:Record<string,{name:string;annualPercent:number}>={
 '01001':{name:'Aguascalientes',annualPercent:1.8},'01002':{name:'Asientos',annualPercent:1.3},
 '01003':{name:'Calvillo',annualPercent:.8},'01004':{name:'Cosío',annualPercent:1.3},
 '01005':{name:'Jesús María',annualPercent:2.8},'01006':{name:'Pabellón de Arteaga',annualPercent:1.3},
 '01007':{name:'Rincón de Romos',annualPercent:1.6},'01008':{name:'San José de Gracia',annualPercent:1.3},
 '01009':{name:'Tepezalá',annualPercent:1.4},'01010':{name:'El Llano',annualPercent:1.1},
 '01011':{name:'San Francisco de los Romo',annualPercent:5.8},
};
export interface CensusGrowthScenario {
 state:'DERIVED';method:'CENSUS_2020_MUNICIPAL_GEOMETRIC_SCENARIO_V1';
 municipalityCode:string;municipalityName:string;annualPercent:number;baseDate:string;targetDate:string;
 basePopulation:number;approximatePopulation:number;elapsedYears:number;sourceReferences:string[];
 rateSource:string;ratePeriod:'2010–2020';formula:string;statisticalErrorMargin:null;assumptions:string[];
}
export function censusAnnualGrowthScenario(context:ScinceDocumentContext|undefined,targetDate:string):CensusGrowthScenario|null{
 const total=scinceReferenceTotals(context).find(r=>r.code==='POBTOT');
 if(!total||total.missingUnits||context?.publicationStatus!=='PUBLISHABLE'||Number(context.snapshot.dataset?.year)!==2020)return null;
 const codes=new Set((context.snapshot.multiunit?.territorialUnits||[]).filter(u=>/^\d{5,}$/.test(String(u.geographicCode))).map(u=>String(u.geographicCode).slice(0,5)));
 if(codes.size!==1)return null;
 const code=[...codes][0],rate=rates[code];if(!rate)return null;
 const date=targetDate?.slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
 const baseDate='2020-03-15',start=Date.parse(baseDate+'T00:00:00Z'),end=Date.parse(date+'T00:00:00Z');
 if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10)!==date||end<start)return null;
 const elapsedYears=(end-start)/(365.2425*86400000),estimate=total.total*Math.pow(1+rate.annualPercent/100,elapsedYears);
 if(!Number.isSafeInteger(Math.round(estimate)))return null;
 const roundingStep=estimate>=10000?100:estimate>=1000?10:1;
 return {state:'DERIVED',method:'CENSUS_2020_MUNICIPAL_GEOMETRIC_SCENARIO_V1',municipalityCode:code,
  municipalityName:rate.name,annualPercent:rate.annualPercent,baseDate,targetDate:date,basePopulation:total.total,
  approximatePopulation:Math.round(estimate/roundingStep)*roundingStep,elapsedYears,sourceReferences:total.sourceReferences,
  rateSource:SOURCE,ratePeriod:'2010–2020',formula:'P(t) = P(2020) × (1 + r/100)^t',statisticalErrorMargin:null,
  assumptions:['El entorno mantiene la tasa histórica del municipio; no es una proyección oficial de INEGI.',
   'La referencia censal puede incluir población fuera del área de estudio. No estima su distribución dentro de manzanas parcialmente incluidas.',
   'No actualiza edad, sexo, vivienda, servicios ni establecimientos DENUE. No equivale a un intervalo de confianza; no existe margen de error validado para este escenario.']};
}
