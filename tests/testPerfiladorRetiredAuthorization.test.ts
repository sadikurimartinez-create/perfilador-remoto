jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:()=>mockFixture.db}));
jest.mock('@/lib/db',()=>({getPool:jest.fn()}));
import {createHash} from 'crypto';
import {AdminAuthorizationProjectionAdapter} from '../src/services/institutionalAuthorizationProjectionRepository';
import {adminFixture} from './helpers/p8InstitutionalAdminFixture';
const master='pandillas-master-custody-v1',old='retired-case',fresh='new-case',mockFixture=adminFixture();
beforeEach(()=>{
 const original=mockFixture.db.runTransaction;mockFixture.db.runTransaction=(work:any)=>original((tx:any)=>work({...tx,getAll:(...refs:any[])=>Promise.all(refs.map(ref=>tx.get(ref)))}));
 mockFixture.seed('authorizationUsers/1',{projectIds:[old,master,fresh]});
 for(const id of [old,master,fresh])mockFixture.seed(`projectAccess/${id}/members/1`,{projectId:id,fixture:'existing'});
 mockFixture.seed('institutionalMaintenance/perfilador-data-reset',{epoch:'reset',active:false,retiredProjectHashes:[createHash('sha256').update(old).digest('hex')]});
});
test('a stale in-flight authority snapshot cannot restore retired grants after the reset; current cases and Pandillas keep their grants',async()=>{
 const projections=[old,master,fresh].map(projectId=>({projectId,institutionalUserId:'1',relation:'ASSIGNED',allowedActions:['READ'],revoked:false,revokedAt:null,policyVersion:'EXPLICIT_ACTION_GRANT_V1',source:'POSTGRESQL',synchronizedAt:1,expiresAt:2,revision:'fixture'}));
 await new AdminAuthorizationProjectionAdapter().commit({institutionalUserId:'1',username:'fixture',role:'ADMIN'},projections as any,100);
 expect(mockFixture.get(`projectAccess/${old}/members/1`)).toBeUndefined();expect(mockFixture.get('authorizationUsers/1').projectIds).toEqual([master,fresh]);
 expect(mockFixture.get(`projectAccess/${master}/members/1`).projectId).toBe(master);expect(mockFixture.get(`projectAccess/${fresh}/members/1`).projectId).toBe(fresh);
 const audit=mockFixture.entries().find(([key])=>key.startsWith('authorizationAudit/'))![1];expect(audit.projectedCount).toBe(2);expect(audit.tombstoneCount).toBe(0);
});
test('malformed retirement metadata fails before any authority mirror is overwritten',async()=>{
 mockFixture.seed('institutionalMaintenance/perfilador-data-reset',{epoch:'reset',retiredProjectHashes:['bad']});const before=mockFixture.entries();
 await expect(new AdminAuthorizationProjectionAdapter().commit({institutionalUserId:'1',username:'fixture',role:'ADMIN'},[],101)).rejects.toThrow('PERFILADOR_RESET_STATE_INVALID');expect(mockFixture.entries()).toEqual(before);
});
