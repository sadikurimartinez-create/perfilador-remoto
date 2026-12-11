import 'server-only';
import type {Pool,PoolClient} from 'pg';
import {validateWriteCapabilityConfiguration,WriteAdministrationError,type WriteBackend} from '@/services/pandillasWriteAdministration';

// No singleton or automatic connection. The application does not instantiate this
// backend until migration, separate credentials and execution are approved.
export const writeCapabilityCheck=`SELECT
 current_database()='Perfil_Remoto' AND current_user=$1 AND session_user=current_user
 AND inet_server_addr() IN ('127.0.0.1'::inet,'::1'::inet) AND inet_server_port()=$4
 AND rolcanlogin AND rolinherit AND NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
 AND rolconfig IS NULL
 AND (SELECT count(*) FROM pg_auth_members WHERE member=r.oid)=1
 AND EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid AND roleid=(SELECT oid FROM pg_roles WHERE rolname=$2) AND NOT admin_option)
 AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r.oid)
 AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('pandillas_write_owner','pandillas_write_registrar','pandillas_write_executor','pandillas_write_maintenance')
  AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolconfig IS NOT NULL))
 AND (SELECT count(*) FROM pg_roles WHERE rolname IN ('pandillas_write_owner','pandillas_write_registrar','pandillas_write_executor','pandillas_write_maintenance'))=4
 AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname=$2))
 AND NOT EXISTS(SELECT 1 FROM pg_shdepend WHERE refclassid='pg_authid'::regclass AND refobjid=r.oid AND deptype='o')
 AND NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema') AND nspname NOT LIKE 'pg_%' AND has_schema_privilege(oid,'CREATE'))
 AND NOT has_database_privilege(current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_%' AND c.relkind IN ('r','p','v','m','f') AND (
   has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(c.oid,'INSERT,UPDATE,REFERENCES')
   OR ((has_table_privilege(c.oid,'SELECT') OR has_any_column_privilege(c.oid,'SELECT')) AND NOT(n.nspname='public'
    AND ((c.relname IN ('geometry_columns','geography_columns') AND c.relkind='v') OR(c.relname='spatial_ref_sys' AND c.relkind='r'))
    AND EXISTS(SELECT 1 FROM pg_depend d JOIN pg_extension e ON e.oid=d.refobjid
     WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.objsubid=0 AND d.refclassid='pg_extension'::regclass
     AND d.refobjsubid=0 AND d.deptype='e' AND e.extname='postgis')))))
 AND NOT EXISTS(SELECT 1 FROM pg_sequence WHERE has_sequence_privilege(seqrelid,'SELECT,USAGE,UPDATE'))
 AND NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE p.prosecdef AND n.nspname NOT IN ('pg_catalog','information_schema') AND has_function_privilege(p.oid,'EXECUTE')
   AND p.oid::regprocedure::text<>ALL($3::text[]))
 AND (SELECT count(*) FROM pg_proc p WHERE p.oid::regprocedure::text=ANY($3::text[])
  AND p.prosecdef AND p.proowner=(SELECT oid FROM pg_roles WHERE rolname='pandillas_write_owner')
  AND p.proconfig=ARRAY['search_path=pg_catalog'] AND has_function_privilege(p.oid,'EXECUTE')
  AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE'))=cardinality($3::text[])
 AS safe FROM pg_roles r WHERE rolname=current_user`;
const scope='pandillas_write_scope(uuid,text,uuid)';
const signatures={REGISTRATION:[scope,'pandillas_write_capture(uuid,uuid,uuid,bigint,text,text,text)',
 'pandillas_write_approve(uuid,text,uuid,uuid,uuid,bigint,text,text,text,text,text,text)','pandillas_write_cancel(uuid,uuid,text)'],
 EXECUTION:[scope,'pandillas_write_apply(uuid,uuid,text,text)']};
export function createWriteSqlBackend(env:NodeJS.ProcessEnv,pools:{registration:Pool;execution:Pool}):WriteBackend {
 // Caller supplies independently constructed pools; SQL verifies actual destinations,
 // identity and privileges, not merely configuration strings.
 return {async transaction(mode,body){
  validateWriteCapabilityConfiguration(env,mode);
  let client:PoolClient|undefined;
  try{
   client=await (mode==='REGISTRATION'?pools.registration:pools.execution).connect();
   await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
   const login=mode==='REGISTRATION'?'pandillas_write_registration_client':'pandillas_write_execution_client';
   const role=mode==='REGISTRATION'?'pandillas_write_registrar':'pandillas_write_executor';
   const configured=new URL(validateWriteCapabilityConfiguration(env,mode));
   const result=await client.query(writeCapabilityCheck,[login,role,signatures[mode],Number(configured.port||5432)]);
   if(result.rows.length!==1||result.rows[0].safe!==true)throw new WriteAdministrationError('WRITE_ADMIN_BLOCKED','SQL_CAPABILITY_CHECK');
   const output=await body({query:async(sql,args)=>client!.query(sql,args)});
   await client.query('COMMIT');return output;
  }catch(error){
   if(client)try{await client.query('ROLLBACK');}catch{/* never log original exceptions */}
   if(error instanceof WriteAdministrationError)throw error;
   throw new WriteAdministrationError('WRITE_OPERATION_REJECTED');
  }finally{client?.release();}
 }};
}
