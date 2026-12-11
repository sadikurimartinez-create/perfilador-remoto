import 'server-only';
import {Pool} from 'pg';
let pool:Pool|undefined;
let configuration:string|undefined;
export function validateSelectionConnection(env:NodeJS.ProcessEnv):string {
 try {
  const raw=env.PANDILLAS_SELECTION_DATABASE_URL;
  if(!raw||raw.trim()!==raw)throw Error();
  const url=new URL(raw), runtime=new URL(env.DATABASE_URL||'');
  const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if(!['postgres:','postgresql:'].includes(url.protocol)||decodeURIComponent(url.username)!=='pandillas_selection_client'
   ||!url.hostname||!url.password||(env.NODE_ENV==='production'&&local)
   ||decodeURIComponent(url.pathname.slice(1))!=='Perfil_Remoto'||url.hash
   ||url.hostname!==runtime.hostname||(url.port||'5432')!==(runtime.port||'5432')||url.pathname!==runtime.pathname
   ||[...url.searchParams.keys()].some(k=>k!=='sslmode')||url.searchParams.getAll('sslmode').length!==1
   ||!(url.searchParams.get('sslmode')==='verify-full'
      ||local&&env.NODE_ENV!=='production'&&url.searchParams.get('sslmode')==='disable'))throw Error();
  return raw;
 }catch{throw Error('SELECTION_CONNECTION_REJECTED');}
}
export async function getPandillasSelectionPool():Promise<Pool>{
 try{
  const raw=validateSelectionConnection(process.env);
  if(configuration&&configuration!==raw)throw Error();
  if(!pool){pool=new Pool({connectionString:raw,max:3,connectionTimeoutMillis:3000});configuration=raw;}
  const client=await pool.connect();
  try{
   await client.query('BEGIN READ ONLY');
   const result=await client.query(`SELECT current_database()='Perfil_Remoto'
    AND current_user='pandillas_selection_client' AND session_user=current_user
    AND rolcanlogin AND rolinherit AND NOT(rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    AND rolconfig IS NULL
    AND (SELECT count(*) FROM pg_roles WHERE rolname IN ('pandillas_selection_owner','pandillas_selection_executor','pandillas_selection_cleaner')
      AND NOT(rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND rolconfig IS NULL)=3
    AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='pandillas_selection_executor'))
    AND (SELECT count(*) FROM pg_auth_members WHERE member=r.oid)=1
    AND EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid
      AND roleid=(SELECT oid FROM pg_roles WHERE rolname='pandillas_selection_executor') AND NOT admin_option)
    AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE roleid=r.oid)
    AND NOT EXISTS(SELECT 1 FROM pg_shdepend WHERE refclassid='pg_authid'::regclass AND refobjid=r.oid AND deptype='o')
    AND NOT has_database_privilege(current_database(),'CREATE') AND NOT has_schema_privilege('public','CREATE')
    AND NOT EXISTS(SELECT 1 FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema')
      AND nspname NOT LIKE 'pg_%' AND has_schema_privilege(oid,'CREATE'))
    AND NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
      AND c.relkind IN ('r','p','v','m','f')
      AND (has_table_privilege(c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       OR has_any_column_privilege(c.oid,'INSERT,UPDATE,REFERENCES')
       OR ((has_table_privilege(c.oid,'SELECT') OR has_any_column_privilege(c.oid,'SELECT'))
        AND NOT(n.nspname='public' AND ((c.relname IN ('geography_columns','geometry_columns') AND c.relkind='v')
         OR(c.relname='spatial_ref_sys' AND c.relkind='r')) AND EXISTS(SELECT 1 FROM pg_depend d
         JOIN pg_extension e ON e.oid=d.refobjid WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.objsubid=0
         AND d.refclassid='pg_extension'::regclass AND d.refobjsubid=0 AND d.deptype='e' AND e.extname='postgis')))))
    AND NOT EXISTS(SELECT 1 FROM pg_sequence WHERE has_sequence_privilege(seqrelid,'SELECT,USAGE,UPDATE'))
    AND NOT EXISTS(SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace
      WHERE f.prosecdef AND n.nspname NOT IN ('pg_catalog','information_schema') AND has_function_privilege(f.oid,'EXECUTE')
      AND f.oid NOT IN ('public.pandillas_selection_create(uuid,text,uuid,timestamptz,timestamptz,timestamptz,text,text,text)'::regprocedure,
       'public.pandillas_selection_read(uuid,text,uuid,bigint)'::regprocedure,
       'public.pandillas_selection_change(uuid,text,uuid,bigint,text,text,text,boolean)'::regprocedure))
    AND (SELECT count(*) FROM pg_proc f WHERE f.oid IN
     ('public.pandillas_selection_create(uuid,text,uuid,timestamptz,timestamptz,timestamptz,text,text,text)'::regprocedure,
      'public.pandillas_selection_read(uuid,text,uuid,bigint)'::regprocedure,
      'public.pandillas_selection_change(uuid,text,uuid,bigint,text,text,text,boolean)'::regprocedure)
      AND f.prosecdef AND f.proowner=(SELECT oid FROM pg_roles WHERE rolname='pandillas_selection_owner')
      AND f.proconfig=ARRAY['search_path=pg_catalog'] AND has_function_privilege(f.oid,'EXECUTE'))=3 AS safe
    FROM pg_roles r WHERE rolname=current_user`);
   if(result.rows.length!==1||result.rows[0].safe!==true)throw Error();
  }finally{try{await client.query('ROLLBACK');}finally{client.release();}}
  return pool;
 }catch{throw Error('SELECTION_CAPABILITY_UNAVAILABLE');}
}
