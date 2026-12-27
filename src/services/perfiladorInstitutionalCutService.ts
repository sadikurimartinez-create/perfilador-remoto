import 'server-only';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {resolveInstitutionalSessionIdentity} from './institutionalSessionIdentityService';
import {authorizeInstitutionalProjectAccess} from './institutionalProjectAccessService';
import {buildInstitutionalCut,institutionalCut,InstitutionalCutError,type CutProject} from '@/utils/perfiladorInstitutionalCut';
const PAGE=25,MAX_PROJECTS=2000,MAX_ROWS=2000,MAX_TOTAL_ROWS=20000;
/** Complete bounded cut. No state writes and no rates from an arbitrary page. */
export async function readPerfiladorInstitutionalCut(token:string,from:string,to:string){
 const actor=await resolveInstitutionalSessionIdentity(token);
 if(!['ADMIN','SUPER_ADMIN'].includes(actor.role))throw new InstitutionalCutError('access','El corte institucional requiere una cuenta supervisora.',403);
 const cut=institutionalCut(from,to),db=getInstitutionalAdminDb(),projects:CutProject[]=[],authorized:string[]=[];
 let cursor:any,scanned=0,totalRows=0;
 const capacity=()=>{throw new InstitutionalCutError('capacity','El volumen requiere un corte asistido de mayor capacidad. No se entregaron indicadores parciales.',422);};
 const readRows=async(ref:any,name:string,field:string)=>{const snap=await ref.collection(name).where(field,'<=',cut.until).orderBy(field).limit(MAX_ROWS+1).get();if(snap.docs.length>MAX_ROWS)capacity();totalRows+=snap.docs.length;if(totalRows>MAX_TOTAL_ROWS)capacity();return snap.docs.map((d:any)=>({...d.data(),id:d.id}));};
 for(;;){
  let query=db.collection('projects').orderBy('__name__').limit(PAGE);if(cursor)query=query.startAfter(cursor);
  const page=await query.get();scanned+=page.docs.length;if(scanned>MAX_PROJECTS)capacity();
  for(let i=0;i<page.docs.length;i+=4){const batch=await Promise.all(page.docs.slice(i,i+4).map(async(p:any)=>{
   const grant=await authorizeInstitutionalProjectAccess({projectId:p.id,sessionToken:token,action:'READ'});if(!grant.allowed)return null;
   if(grant.actor.institutionalUserId!==actor.institutionalUserId||grant.actor.role!==actor.role)throw new InstitutionalCutError('access','Cambió la autorización; vuelve a consultar el corte.',403);
   const data=p.data();if(data.deleted||data.documentGovernance?.module&&data.documentGovernance.module!=='Per')return null;
   authorized.push(p.id);const ref=db.doc('projects/'+p.id);
   const [feedback,deliveries,downloads]=await Promise.all([readRows(ref,'intelligence_cycle_feedback','at'),readRows(ref,'intelligence_cycle_deliveries','authorizedAt'),readRows(ref,'intelligence_cycle_downloads','at')]);
   return {projectId:p.id,folio:data.documentGovernance?.folio??data.numeroExpediente??p.id,feedback,deliveries,downloads} as CutProject;
  }));projects.push(...batch.filter((p):p is CutProject=>p!==null));}
  if(page.docs.length<PAGE)break;cursor=page.docs.at(-1);
 }
 // Recheck every included scope; a concurrent revocation invalidates the cut.
 for(let i=0;i<authorized.length;i+=4)await Promise.all(authorized.slice(i,i+4).map(async projectId=>{
  const grant=await authorizeInstitutionalProjectAccess({projectId,sessionToken:token,action:'READ'});
  if(!grant.allowed||grant.actor.institutionalUserId!==actor.institutionalUserId||grant.actor.role!==actor.role)throw new InstitutionalCutError('access','Cambió el acceso a un expediente. Vuelve a consultar el corte.',403);
 }));
 const fresh=await resolveInstitutionalSessionIdentity(token);if(fresh.institutionalUserId!==actor.institutionalUserId||fresh.role!==actor.role)throw new InstitutionalCutError('access','Cambió la sesión; vuelve a consultar el corte.',403);
 return buildInstitutionalCut(projects.sort((a,b)=>a.projectId.localeCompare(b.projectId)),cut);
}
