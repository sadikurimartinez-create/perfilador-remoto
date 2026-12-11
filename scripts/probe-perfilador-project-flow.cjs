'use strict';
const fs=require('fs'),ts=require('typescript'),Module=require('module'),original=Module._load;
Module._load=function(id,...args){return id==='server-only'?{}:original.call(this,id,...args)};
require('tsconfig-paths/register');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{target:9,module:1,esModuleInterop:true}}).outputText,f);
(async()=>{
 const id=process.env.PERFILADOR_VERIFY_PROJECT_ID;if(!id){console.log(JSON.stringify({status:'PERFILADOR_EXACT_PROJECT_PROBE_NOT_REQUESTED'}));return;}
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('PROJECT_PROBE_ID_INVALID');
 let pools;
 try{
  const db=require('../src/lib/firebaseAdmin.ts').getInstitutionalAdminDb(),ref=db.collection('projects').doc(id),project=(await ref.get()).data();
  if(!project||project.deleted)throw Error('PROJECT_PROBE_NOT_FOUND');
  const geography=require('../src/utils/scinceQueryGeometry.ts').readScinceCanonicalGeography(project.canonicalGeography),configuration=require('../src/lib/scinceRadiusConfiguration.ts').readProjectScinceRadiusConfiguration(project);
  if(!geography||!configuration)throw Error('PROJECT_PROBE_GEOGRAPHY_MISSING');
  pools=require('../src/lib/db.ts');
  const scince=await require('../src/lib/inegiMultiunitResolver.ts').resolveInegiMultiunit(id,geography,undefined,configuration,{allowLargeCoverage:true});
  if(!scince.success)throw Error(scince.code);
  if(scince.observation.schemaVersion!=='SCINCE_COMPACT_SNAPSHOT_V2')throw Error('PROJECT_PROBE_SCINCE_INVALID');
  const compact=scince.observation,codec=require('../src/utils/scinceCompactSnapshot.ts'),repository=require('../src/lib/scinceObservationRepository.ts').createScinceMaterializationRepository(pools.getPool());
  const rows=await repository.readReferencedObservations(compact.releaseIdentity.releaseId,compact.observations.map(o=>({geographicLevel:o.geographicLevel,sourceRowKey:o.sourceRowKey}))),byKey=new Map(rows.map(r=>[r.geographicLevel+':'+r.sourceRowKey,r]));
  const restored=compact.observations.map(o=>{const row=byKey.get(o.geographicLevel+':'+o.sourceRowKey);if(!row)throw Error('PROJECT_PROBE_SCINCE_SOURCE_MISSING');const actual={...o,rawValues:o.usage==='ENUMERATION_ONLY'?null:row.rawValues};if(codec.fingerprintScinceCompactObservation(actual)!==o.observationFingerprint)throw Error('PROJECT_PROBE_SCINCE_SOURCE_CHANGED');return actual;});
  if(codec.fingerprintScinceCompactProfile(codec.buildScinceCompactProfile(restored,compact.partitionEvidence,compact.officialBaseProfile2020.limitations))!==compact.officialBaseProfile2020.profileFingerprint)throw Error('PROJECT_PROBE_SCINCE_PROFILE_CHANGED');
  const photos=(await ref.collection('photos').get()).docs.map(d=>d.data()).filter(p=>p.lat!=null&&p.lng!=null&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng)));
  if(!photos.length)throw Error('PROJECT_PROBE_PHOTO_GPS_MISSING');
  const denue=await require('../src/lib/osintActions.ts').getDenueData(photos.reduce((n,p)=>n+Number(p.lat),0)/photos.length,photos.reduce((n,p)=>n+Number(p.lng),0)/photos.length,500);
  if(!denue.exito)throw Error('PROJECT_PROBE_DENUE_FAILED');
  const pois=require('../src/utils/institutionalStructuredPersistence.ts').prepareDenuePoisForProject(denue,{expedienteId:id,canonicalGeography:project.canonicalGeography,radiusMeters:500});
  if(!pois.length)throw Error('PROJECT_PROBE_DENUE_NO_COMPATIBLE_POIS');
  const encoded=await require('../src/utils/scinceSnapshotStorage.ts').encodeScinceAnalysisForStorage({...project.iaAnalysis,scinceCanonicalSnapshot:compact});
  const decoded=await require('../src/utils/scinceSnapshotStorage.ts').decodeScinceAnalysisFromStorage(encoded);if(JSON.stringify(decoded.scinceCanonicalSnapshot)!==JSON.stringify(compact))throw Error('PROJECT_PROBE_SCINCE_STORAGE_CHANGED');
  const parentPreview={...project,denueContextRef:{version:'PERFILADOR_DENUE_CONTEXT_REF_V1',contextId:'x'.repeat(64),sha256:'x'.repeat(64)},iaAnalysis:encoded};delete parentPreview.denuePois;
  const projectedParentBytes=Buffer.byteLength(JSON.stringify(parentPreview));if(projectedParentBytes>1000000)throw Error('PROJECT_PROBE_PARENT_CAPACITY_EXCEEDED');
  console.log(JSON.stringify({status:'PERFILADOR_EXACT_PROJECT_STORAGE_BUDGET_PASSED',canonicalDenuePois:pois.length,privateDenueBytes:Buffer.byteLength(JSON.stringify(pois)),projectedParentBytes}));
  console.log(JSON.stringify({status:'PERFILADOR_EXACT_PROJECT_FLOW_PASSED',photos:photos.length,scinceUnits:scince.observation.territorialUnits.length,scinceObservations:scince.observation.observations.length,scinceEncoding:scince.observation.encodingVersion,scinceBytes:Buffer.byteLength(JSON.stringify(scince.observation)),pinnedRowsAndProfileVerified:true,denueUnits:denue.total,denueBytes:Buffer.byteLength(JSON.stringify(denue)),institutionalRecordsModified:false,humanDecisionsModified:false,personalDataSentToAi:false}));
 }finally{if(pools)await pools.getPool().end();const admin=require('firebase-admin/app');await Promise.all(admin.getApps().map(app=>admin.deleteApp(app)));}
})().catch(error=>{console.error(JSON.stringify({status:'PERFILADOR_EXACT_PROJECT_FLOW_FAILED',code:/^[A-Z0-9_]+$/.test(error.message||'')?error.message:error.code||'UNAVAILABLE'}));process.exitCode=1});
