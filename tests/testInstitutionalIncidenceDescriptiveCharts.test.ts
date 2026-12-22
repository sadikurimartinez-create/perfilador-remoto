import {buildInstitutionalDescriptiveCharts,paginateInstitutionalDescriptiveCharts} from '../src/utils/institutionalDescriptiveCharts';
import {buildSharedIncidenceReportSnapshot} from '../src/utils/sharedIncidenceReportSnapshot';
import {buildCanonicalProjectGeography} from '../src/utils/canonicalProjectGeography';
import {PERFILADOR_CRIME_CATEGORIES} from '../src/utils/perfiladorCrimeSelection';
import {institutionalReportFailure} from '../src/utils/institutionalReportFailure';
import {ChartRenderer} from '../src/document-engine/ChartRenderer';
import {perfiladorAiFailure} from '../src/utils/perfiladorAiFailure';

function snapshot(){
 const geo=buildCanonicalProjectGeography({projectId:'qa',geographyId:'geo',type:'INDIVIDUAL',now:1,points:[{lat:21.88,lng:-102.29}]});
 const temporal={version:'SELECTED_TEMPORAL_AGGREGATES_V2',cutoffDate:'2026-12-03',earliestAcceptedDate:'2016-01-01',validDates:10,anomalousDates:0,futureDates:0,beforeAcceptedPeriod:0,selectedRange:{start:'2025-01-01',end:'2026-06-20'},byYear:[{value:'2025',records:6},{value:'2026',records:4}],byWeekday:[{value:'1',records:6},{value:'7',records:4}],byHour:[{value:null,records:2},{value:'0',records:3},{value:'13',records:5}],missingHours:2,midnightHours:3,interestWindow:{startHour:13,endHourExclusive:19,records:5,status:'REFERENCE_NOT_CONFIRMED_OPERATIONAL_WINDOW'}};
 const result:any={version:'SHARED_INSTITUTIONAL_INCIDENCE_V1',projectId:'qa',geographyId:'geo',geographyFingerprint:'a'.repeat(64),from:temporal.selectedRange.start,to:temporal.selectedRange.end,radiusMeters:500,queriedAt:'2026-12-03T16:00:00Z',detail:'AGGREGATE_ONLY',attribution:'NOT_PERFORMED',acquisitionPolicy:'PERFILADOR_ALL_TIME_CRIMES_V1',temporalScope:'ALL_AVAILABLE',selectedCategories:PERFILADOR_CRIME_CATEGORIES.map(c=>c.id),temporalDistribution:'SELECTED_TEMPORAL_AGGREGATES_V2',channels:[{channel:'INCIDENCE',status:'SUCCESS',total:10,sourceRevision:'b'.repeat(64),byOffence:[{value:PERFILADOR_CRIME_CATEGORIES[0].label,records:6},{value:PERFILADOR_CRIME_CATEGORIES[1].label,records:4}],byDate:[],datasets:[{id:'qa-source',name:'Fuente QA',version:'v1',start:'2016-01-01',end:'2026-12-01',sourceOrganization:'Organización fuente QA'}],selectedTemporal:temporal}]};
 return buildSharedIncidenceReportSnapshot(result,geo,'qa-export');
}

test('all four admitted incidence distributions have source-bound readings, counts and selected dates',()=>{
 const input=snapshot(),before=JSON.stringify(input),charts=buildInstitutionalDescriptiveCharts(undefined,[],input);
 expect(charts).toHaveLength(4);
 for(const chart of charts){expect(chart.rows.reduce((sum,r)=>sum+r.value,0)).toBe(10);expect(chart.note).toContain('2025-01-01 a 2026-06-20');expect(chart.note).not.toContain('2016-01-01 a 2026-12-01');expect(chart.reading).toContain('10 registros');expect(chart.unit).toContain('no delitos confirmados');}
 const hours=charts.find(c=>c.visualId.endsWith('hours'))!;
 expect(hours.rows).toEqual(expect.arrayContaining([{label:'Sin hora',value:2,displayValue:'2'},{label:'0',value:3,displayValue:'3'}]));
 expect(hours.note).toContain('sin confirmar medianoche real');expect(hours.reading).toContain('no constituyen un horario operativo recomendado');
 expect(JSON.stringify(input)).toBe(before);
});

test('inconsistent admitted temporal aggregates cannot silently become a chart',()=>{
 const input=snapshot();input.sharedInstitutionalSources.channels[0].selectedTemporal!.byHour[0].records=9;
 expect(()=>buildInstitutionalDescriptiveCharts(undefined,[],input)).toThrow('SHARED_INCIDENCE_REPORT_INVALID');
});

test('an absent or unrelated source does not manufacture incidence charts',()=>{
 expect(buildInstitutionalDescriptiveCharts(undefined,[])).toEqual([]);
 expect(buildInstitutionalDescriptiveCharts(undefined,[],{schemaVersion:'UNKNOWN'})).toEqual([]);
});

test('a missing visual identifies its field and reference without reflecting arbitrary source URLs',()=>{
 const error=institutionalReportFailure('REPORT_VISUAL_COVERAGE_INCOMPLETE',409,undefined,[{field:'photograph',itemId:'photo-qa',code:'ASSET_UNAVAILABLE'},{field:'chart',itemId:'https://untrusted.invalid/private',code:'ASSET_UNAVAILABLE'}]);
 expect(error.message).toContain('Fotografía photo-qa');expect(error.message).not.toContain('https://');expect(error.targetId).toBe('perfilador-step-album');
});

test('a single valid descriptive bucket renders without inventing a second category',()=>{
 const spec=ChartRenderer.buildDescriptiveBars({visualId:'one-year',title:'Año de fuente',source:'Fuente admitida',unit:'Registros',note:'Cobertura limitada',rows:[{label:'2026',value:5,displayValue:'5'}]});
 expect(spec.svg).toContain('2026');expect((spec.svg.match(/fill="#17618a"/g)??[])).toHaveLength(1);
});

test('dense distributions keep all rows, their common scale and a single complete reading',()=>{
 const rows=Array.from({length:25},(_,i)=>({label:String(i),value:i,displayValue:String(i)}));
 const panels=paginateInstitutionalDescriptiveCharts([{visualId:'hours',title:'Horas',source:'Fuente',unit:'Registros',note:'Cobertura original',reading:'Lectura del universo completo',rows}]);
 expect(panels).toHaveLength(4);expect(panels.flatMap(p=>p.rows)).toEqual(rows);expect(panels.every(p=>p.rows.length<=8&&p.scaleMaximum===24)).toBe(true);expect(panels.filter(p=>p.reading)).toHaveLength(1);expect(new Set(panels.map(p=>p.visualId)).size).toBe(4);
});

test('HTTP 402 is reported precisely and never described as an ordinary retryable outage',()=>{
 const failure=perfiladorAiFailure(Object.assign(Error('GOOGLE_AI_UNAVAILABLE'),{attempts:[{httpStatus:402,category:'REJECTED'}]}));
 expect(failure?.code).toBe('PERFILADOR_AI_PAYMENT_REQUIRED');expect(failure?.error).toContain('HTTP 402');expect(failure?.error).toContain('No se confirmó un análisis');expect(failure?.error).not.toContain('temporalmente');
});
