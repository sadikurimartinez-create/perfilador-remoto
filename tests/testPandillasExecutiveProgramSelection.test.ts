jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/googleWebRuntime',()=>({createGoogleWebRuntime:()=>({project:'project-fixture',auth:{getAccessToken:async()=>'fixture-token'}})}));
import {analyzeExecutiveProgramProfile} from '../src/services/pandillasExecutiveProgramAnalysis';
import {executiveProgramFailureMessage} from '../src/modules/pandillas/executivePrograms';
const programs=Array.from({length:6},(_,i)=>({id:'registered-'+i,name:'Programa registrado '+i,institution:'Institución registrada '+i,actions:'Atención preventiva voluntaria',population:'Población sintética',startsOn:'',endsOn:'',active:true}));
const output=()=>({programs:Array.from({length:5},(_,i)=>({id:'P'+i,reason:'Opción para valoración, sujeta a confirmación.'}))});
const response=(value:unknown)=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]}));
const original=process.env;
beforeEach(()=>{process.env={...original,GCP_PROJECT_ID:'project-fixture',GEMINI_API_KEY:'blocked-api-key',PANDILLAS_EXECUTIVE_MODEL:'gemini-3.1-flash-lite',PANDILLAS_EXECUTIVE_ALTERNATE_MODELS:'gemini-3.5-flash'};jest.spyOn(console,'warn').mockImplementation(()=>{});});
afterEach(()=>{process.env=original;jest.restoreAllMocks();});
test('exactly five model aliases bind to the registered names and authorities',async()=>{
 const value:any=output();value.programs[0].name='Invented name';value.programs[0].institution='Invented authority';const fetcher=jest.spyOn(global,'fetch').mockResolvedValue(response(value)),checkpoint=jest.fn().mockResolvedValue(undefined);
 const result=await analyzeExecutiveProgramProfile({integrantes:10},programs,checkpoint);expect(result.programs).toHaveLength(5);expect(new Set(result.programs.map(p=>p.id)).size).toBe(5);expect(result.programs[0]).toMatchObject({id:programs[0].id,name:programs[0].name,institution:programs[0].institution});expect(fetcher.mock.calls[0][0]).toContain('aiplatform.googleapis.com');expect(checkpoint).toHaveBeenCalled();
});
test('invalid selections recover once with the alternate and never exceed two native calls',async()=>{
 const invalid=output();invalid.programs[1].id='P0';const fetcher=jest.spyOn(global,'fetch').mockResolvedValueOnce(response(invalid)).mockResolvedValueOnce(response(output()));const result=await analyzeExecutiveProgramProfile({},programs,async()=>{});expect(result.programs).toHaveLength(5);expect(fetcher).toHaveBeenCalledTimes(2);expect(fetcher.mock.calls[1][0]).toContain('gemini-3.5-flash');
});
test('unknown program identities remain blocked instead of inventing a five-program fallback',async()=>{
 const invalid=output();invalid.programs[0].id='P99';const fetcher=jest.spyOn(global,'fetch').mockImplementation(async()=>response(invalid));await expect(analyzeExecutiveProgramProfile({},programs,async()=>{})).rejects.toThrow('EXECUTIVE_PROGRAMS_INVALID');expect(fetcher).toHaveBeenCalledTimes(2);
});
test('billing errors remain explicit and the user-facing message preserves the five-program requirement',async()=>{
 const fetcher=jest.spyOn(global,'fetch').mockResolvedValue(new Response('{}',{status:402}));await expect(analyzeExecutiveProgramProfile({},programs,async()=>{})).rejects.toThrow('EXECUTIVE_PROGRAMS_BILLING_BLOCKED');expect(fetcher).toHaveBeenCalledTimes(1);expect(executiveProgramFailureMessage('EXECUTIVE_PROGRAMS_BILLING_BLOCKED')).toContain('facturación');expect(executiveProgramFailureMessage('EXECUTIVE_PROGRAMS_AUTH_REQUIRED')).toContain('sesión');
});
