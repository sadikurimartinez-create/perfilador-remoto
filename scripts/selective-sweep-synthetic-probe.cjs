'use strict';
// This calibration is wholly synthetic. It neither resolves sessions nor reads a database.
module.exports=async function(){
 const {generateSelectiveSweepAnalysis}=require('../src/services/pandillasSelectiveSweepAnalysis.ts');
 const {prepareSelectiveSweepPrint}=require('../src/services/pandillasSelectiveSweepPrint.ts');
 const offences=['NARCOMENUDEO','VIOLENCIA DE PAREJA','VIOLENCIA FAMILIAR'],counts=[4,3,2],keys=['synthetic-reference-one','synthetic-reference-two'];
 const result={fingerprint:'0'.repeat(64),request:{from:'2026-01-01',to:'2026-09-30',offences},targets:keys.map((key,i)=>({key,kind:i?'DECLARED_ZONE':'DOMICILE'})),omitted:{members:0,shapes:0},statistics:{total:9,byOffence:offences.map((value,i)=>({value,records:counts[i]})),byTarget:keys.map(key=>({key,records:9}))},
 crosses:{byTargetOffence:keys.flatMap(key=>offences.map((offence,i)=>({key,offence,records:counts[i]}))),byOffenceMonth:offences.map((offence,i)=>({offence,month:'2026-07',records:counts[i]})),byOffenceHour:offences.map((offence,i)=>({offence,hour:8,records:counts[i]}))},
 map:{cells:[{cellId:'synthetic-cell',offence:'NARCOMENUDEO',records:4,lat:21.88,lng:-102.29},{cellId:'synthetic-cell',offence:'VIOLENCIA DE PAREJA',records:3,lat:21.88,lng:-102.29}],areas:[],representedRecords:7,suppressedRecords:2,limitedRecords:0}};
 result.input={request:result.request,domicileGangId:'synthetic-domicile-gang',zoneGangIds:['synthetic-zone-gang']};result.targets.forEach((t,i)=>t.gangId=i?'synthetic-zone-gang':'synthetic-domicile-gang');
 console.log(JSON.stringify({status:'SELECTIVE_SWEEP_SYNTHETIC_PROBE_STARTED',institutionalRecordsRead:0,personalDataSent:false}));
 const analysis=await generateSelectiveSweepAnalysis(result,async()=>{}),map=await prepareSelectiveSweepPrint(result,async()=>{});
 if(!analysis.findings.length||!analysis.findings.every(f=>f.evidence.length)||map.backgroundStatus!=='AVAILABLE')throw Error('SELECTIVE_SWEEP_SYNTHETIC_PROBE_FAILED');
 console.log(JSON.stringify({status:'SELECTIVE_SWEEP_AI_AND_MAP_PROBE_PASSED',model:analysis.model,findings:analysis.findings.length,sourceEvidenceValidated:true,printBackgroundAvailable:true,institutionalRecordsRead:0,personalDataSent:false}));
};
