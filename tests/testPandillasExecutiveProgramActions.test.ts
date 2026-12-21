jest.mock('server-only',()=>({}),{virtual:true});
const mockGang=jest.fn(),mockEligible=jest.fn(),mockAnalyze=jest.fn();
jest.mock('next/headers',()=>({cookies:async()=>({get:(name:string)=>name==='ceipol_session'?{value:'fixture-session'}:undefined})}));
jest.mock('@/lib/institutionalPandillasReadActions',()=>({readInstitutionalExecutiveGang:(...args:unknown[])=>mockGang(...args)}));
jest.mock('@/services/pandillasExecutivePanelService',()=>({createExecutivePanelService:()=>({eligible:(...args:unknown[])=>mockEligible(...args)})}));
jest.mock('@/services/pandillasExecutiveProgramAnalysis',()=>({analyzeExecutiveProgramProfile:(...args:unknown[])=>mockAnalyze(...args)}));
jest.mock('@/modules/pandillas/executiveSheet',()=>({executiveGangText:()=>[{text:'Perfil sintético.'}]}));
import {getExecutiveProgramSuggestions} from '../src/lib/pandillasExecutiveProgramActions';
beforeEach(()=>{jest.clearAllMocks();jest.spyOn(console,'warn').mockImplementation(()=>{});mockGang.mockResolvedValue({id:'g',projectId:'project-fixture',integrantes:[],resumenInteligencia:'Prueba'});mockEligible.mockResolvedValue({fingerprint:'catalog-fixture',programs:Array.from({length:6},(_,i)=>({id:'p'+i}))});});
afterEach(()=>jest.restoreAllMocks());
test.each(['EXECUTIVE_PROGRAMS_BILLING_BLOCKED','EXECUTIVE_PROGRAMS_CONNECTION_DENIED','EXECUTIVE_PROGRAMS_TIMEOUT'])('the server action preserves the actionable failure %s',async code=>{
 mockAnalyze.mockRejectedValue(Error(code));expect(await getExecutiveProgramSuggestions('g')).toEqual({status:'BLOCKED',code});expect(mockEligible).toHaveBeenCalledWith('fixture-session');
});
test('an expired platform session is distinct from provider billing and permission failures',async()=>{
 mockGang.mockRejectedValueOnce(Error('PROJECT_ACCESS_UNAUTHENTICATED'));expect(await getExecutiveProgramSuggestions('g')).toEqual({status:'BLOCKED',code:'EXECUTIVE_PROGRAMS_AUTH_REQUIRED'});expect(mockAnalyze).not.toHaveBeenCalled();
});
test('the visible eligible catalog must contain five entries before requesting AI',async()=>{
 mockEligible.mockResolvedValue({fingerprint:'catalog',programs:[]});expect(await getExecutiveProgramSuggestions('g')).toEqual({status:'BLOCKED',code:'EXECUTIVE_PROGRAMS_INSUFFICIENT',available:0});expect(mockAnalyze).not.toHaveBeenCalled();
});
test('catalog errors and access denials remain explicit',async()=>{
 mockEligible.mockRejectedValueOnce(Error('EXECUTIVE_PANEL_CATALOG_INVALID'));expect(await getExecutiveProgramSuggestions('g')).toEqual({status:'BLOCKED',code:'EXECUTIVE_PROGRAMS_CATALOG_INVALID'});mockEligible.mockRejectedValueOnce(Error('EXECUTIVE_PANEL_DENIED'));expect(await getExecutiveProgramSuggestions('g')).toEqual({status:'BLOCKED',code:'EXECUTIVE_SHEET_DENIED'});
});
