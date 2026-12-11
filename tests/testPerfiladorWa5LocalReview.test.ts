jest.mock('server-only', () => ({}), {virtual:true});
jest.mock('@/lib/firebaseAdmin', () => ({getInstitutionalAdminDb:jest.fn()}));
jest.mock('@/services/institutionalProjectAccessService',()=>({authorizeInstitutionalProjectAccess:jest.fn()}));
jest.mock('@/services/institutionalIntelligenceTasking',()=>({requireConfirmedIntelligenceTasking:jest.fn()}));
jest.mock('@/services/wa5Client',()=>({wa5Client:jest.fn()}));
jest.mock('@/utils/multisourceLegacyCompatibility',()=>({institutionalWaWireTasking:jest.fn(()=>({})),validatedWaDual:jest.fn()}));
import {buildWaLocalHumanDecision,listPerfiladorWa5LocalReviews,reviewPerfiladorWa5Local} from '../src/services/perfiladorWa5LocalReview';
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {authorizeInstitutionalProjectAccess} from '../src/services/institutionalProjectAccessService';
import {requireConfirmedIntelligenceTasking} from '../src/services/institutionalIntelligenceTasking';
import {wa5Client} from '../src/services/wa5Client';
import {validatedWaDual} from '../src/utils/multisourceLegacyCompatibility';
import type {WaOriginRecord} from '../src/types/wa5InstitutionalCuration';

const reportId='00000000-0000-4000-8000-000000000001';
const record:WaOriginRecord={report_id:reportId,canonical_report_id:reportId,group_id:'00000000-0000-4000-8000-000000000002',
  original_text:'ORIGINAL PRIVADO 4491234567',parsed_fields:{},source_reliability:'B',handling_code:4,effective_handling_code:4,
  scope_tags:['operativo'],review_state:'REVIEWED',reviewed_by:'user:origin',reviewed_at:'2026-12-01T00:00:00Z',review_version:1,
  eligible_for_exploitation:true,source_class:'REPORTE_OPERATIVO_WA_NO_VALIDADO'};
const tasking:any={project_id:'project-1',tasking_id:'tasking-1',version:1,content_sha256:'a'.repeat(64),
  bindings:{geography_id:'geography-1',geography_revision:'b'.repeat(64),contextual_area_ref:'c'.repeat(64)},
  payload:{audience_destination:{unit:'PPC'}}};
const choice={reportId,informationValidity:2 as const,spatial:'IN_SCOPE' as const,thematic:'IN_SCOPE' as const,rationale:'Pertinente para verificar accesos del sector.'};

test('decisión humana vincula original, fuente, tasking y manejo sin afirmar independencia',()=>{
  const decision=buildWaLocalHumanDecision(record,choice,tasking,'user:analyst',new Date('2026-12-10T12:00:00Z'));
  expect(decision.evaluation).toMatchObject({eval_code_4x4:'B2',source_reliability:'B',handling_code:4,
    independence:'UNKNOWN',corroboration_refs:[],local_review_state:'REVIEWED',evaluation_state:'HUMAN_CONFIRMED'});
  expect(decision.original_sha256).toHaveLength(64);
  expect(record.source_class).toBe('REPORTE_OPERATIVO_WA_NO_VALIDADO');
  expect(decision.evaluation?.origin_review_state).toBe('REVIEWED');
});
test('no admite validez independiente no acreditada ni fuente sin revisión de origen',()=>{
  expect(()=>buildWaLocalHumanDecision(record,{...choice,informationValidity:3 as any},tasking,'user:analyst')).toThrow('WA5_REVIEW_INVALID');
  expect(()=>buildWaLocalHumanDecision({...record,review_state:'PENDING'},choice,tasking,'user:analyst')).toThrow('WA5_REVIEW_INVALID');
});

test('la bandeja conserva familias sin exponer originales, hashes ni identificadores directos',async()=>{
  (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:true,actor:{institutionalUserId:'analyst'},project:{documentGovernance:{classification:'Reservado',requestId:'request-1'}}});
  (requireConfirmedIntelligenceTasking as jest.Mock).mockResolvedValue(tasking);
  (wa5Client as jest.Mock).mockResolvedValue({status:'AVAILABLE'});
  (validatedWaDual as jest.Mock).mockReturnValue({docA:{curated_evidence:[{evidence_ref:reportId,summary:'Nombre: Persona Prueba, teléfono 4491234567',fecha_hecho:'2026-12-01'}]},technicalAnnex:{included_records:[record],excluded_records:[{...record,report_id:'00000000-0000-4000-8000-000000000003',exclusion_codes:['DUPLICATE']}]}});
  (getInstitutionalAdminDb as jest.Mock).mockReturnValue({doc:()=>({get:async()=>({data:()=>undefined})})});
  const queue=await listPerfiladorWa5LocalReviews('project-1','session');
  expect(queue).toMatchObject({status:'AVAILABLE',distinctCanonicalReports:1,forwardedOrDuplicateCount:1,confidenceHighPermitted:false});
  expect(JSON.stringify(queue)).not.toMatch(/4491234567|ORIGINAL PRIVADO|original_sha256|doc_b/);
});

test('la evaluación se guarda por versión del tasking y conserva revisión humana',async()=>{
  const create=jest.fn(async(_value:unknown)=>undefined),paths:string[]=[];
  (authorizeInstitutionalProjectAccess as jest.Mock).mockResolvedValue({allowed:true,actor:{institutionalUserId:'analyst'},project:{}});
  (requireConfirmedIntelligenceTasking as jest.Mock).mockResolvedValue(tasking);
  (wa5Client as jest.Mock).mockResolvedValue({status:'AVAILABLE'});
  (validatedWaDual as jest.Mock).mockReturnValue({docA:{curated_evidence:[]},technicalAnnex:{included_records:[record],excluded_records:[]}});
  (getInstitutionalAdminDb as jest.Mock).mockReturnValue({doc:(path:string)=>{paths.push(path);return{get:async()=>({data:()=>undefined}),create};}});
  const result=await reviewPerfiladorWa5Local('project-1','session',choice);
  expect(result).toMatchObject({evaluationState:'REVIEWED',sourceClass:'REPORTE_OPERATIVO_WA_NO_VALIDADO'});
  expect(paths).toContain(`projects/project-1/wa5_local_evaluations/${reportId}__1`);
  expect(create).toHaveBeenCalledTimes(1);
  expect(create.mock.calls[0][0].evaluation).toMatchObject({reviewed_by:'user:analyst',independence:'UNKNOWN'});
});
