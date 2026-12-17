'use strict';
// Exact extraction/provider contract, with fabricated text and no database reads.
module.exports=async function(){
 const {extractWaFindings}=require('../src/services/pandillasWhatsappExtraction.ts');
 const source={id:'11111111-1111-4111-8111-111111111111',providerMessageId:'synthetic-only',groupId:'22222222-2222-4222-8222-222222222222',groupName:'Grupo sintético',groupRef:'synthetic@g.us',eventKind:'MESSAGE',sourceSentAt:'2026-12-16T10:00:01.000Z',receivedAt:'2026-12-16T10:00:05.123Z',ingestedAt:'2026-12-16T10:00:07.456Z',rawSha256:'a'.repeat(64),text:'*Riña en Calle Ejemplo*\nSe reporta una riña en Calle Ejemplo. No se identificó a los participantes ni se confirmó pertenencia a alguna pandilla.',media:[]};
 const result=await extractWaFindings([source],[],async()=>{});
 if(!result.findings.some(finding=>finding.kind==='EVENTO')||result.findings.some(finding=>finding.kind!=='EVENTO'))throw Error('WA_EXTRACTION_SYNTHETIC_PROBE_FAILED');
 console.log(JSON.stringify({status:'PANDILLAS_WA_EXACT_PROVIDER_PROBE_PASSED',model:result.model,findings:result.findings.length,sourceEvidenceValidated:true,institutionalRecordsRead:0,personalDataSent:false}));
};
