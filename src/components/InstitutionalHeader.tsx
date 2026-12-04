"use client";
import Image from 'next/image';
import {PLATFORM_EMBLEMS,INSTITUTIONAL_EMBLEMS} from '@/lib/platformEmblems';
import {AppearanceSelector} from '@/components/AppearanceSelector';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useRef} from 'react';
import {useAuth} from '@/context/AuthContext';
import {PLATFORM_NAME,INSTITUTION_NAME,SECRETARIAT_NAME} from '@/lib/platformIdentity';

const modules=[
 {href:'/command',label:'Centro de Mando EIGO'},
 {href:'/mineria-analisis',label:'MinerÃ­a y AnÃ¡lisis de la InformaciÃ³n (MAI)'},
 {href:'/inundaciones',label:'Inundaciones'},
 {href:'/pandillas',label:'Pandillas'},
 {href:'/perfilador',label:'Perfilador'},
 {href:'/conexiones',label:'Centro de Conexiones'},
 {href:'/whatsapp-grupos',label:'Whatsapp Grupos'},
];
export function InstitutionalHeader(){
 const {user,logout}=useAuth(),pathname=usePathname(),header=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  const element=header.current;if(!element)return;
  const update=()=>document.documentElement.style.setProperty('--eigo-header-height',Math.ceil(element.getBoundingClientRect().height)+'px');
  update();const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(update):null;observer?.observe(element);
  window.addEventListener('resize',update);return()=>{observer?.disconnect();window.removeEventListener('resize',update);};
 },[]);
 const selected=(href:string)=>href==='/perfilador'?pathname==='/perfilador'||pathname.startsWith('/project/'):href==='/mineria-analisis'?pathname.startsWith('/mineria-analisis')||pathname.startsWith('/incidencia'):pathname===href||pathname.startsWith(href+'/');
 return <header ref={header} className="eigo-header" aria-label="Encabezado institucional EIGO">
  <div className="eigo-identity">
   <Image src={INSTITUTIONAL_EMBLEMS.ceipol} alt="Centro de Estudios en Seguridad PÃºblica y PolÃ­tica Criminal" width={52} height={52} unoptimized className="eigo-emblem"/>
   <div className="eigo-identity-text">
    <Link href="/" className="eigo-brand"><Image src={PLATFORM_EMBLEMS.eigo.src} alt="Emblema de EIGO" width={76} height={76} sizes="76px" className="eigo-header-brand-emblem"/><h1>{PLATFORM_NAME}</h1></Link>
    <p className="eigo-institution">{INSTITUTION_NAME}</p>
    <p className="eigo-secretariat">{SECRETARIAT_NAME}</p>
   </div>
   <Image src={INSTITUTIONAL_EMBLEMS.ssp} alt="SecretarÃ­a de Seguridad PÃºblica del Estado" width={52} height={52} unoptimized className="eigo-emblem"/>
  </div>
  <div className="eigo-appearance-row"><AppearanceSelector/></div>
  {user&&<>
   <div className="eigo-header-row"><nav className="eigo-account-actions" aria-label="Cuenta y administraciÃ³n">
    <Link href="/perfil" className="eigo-action" aria-current={pathname==='/perfil'?'page':undefined}>Mi Perfil</Link>
    <Link href="/drive-ingest" className="eigo-action" aria-current={pathname==='/drive-ingest'?'page':undefined}>Ingesta Drive</Link>
    <Link href="/admin/incidencia" className="eigo-action" aria-current={pathname==='/admin/incidencia'?'page':undefined}>Actualizar Acervo</Link>
    {(user.role==='ADMIN'||user.role==='SUPER_ADMIN')&&<Link href="/admin" className="eigo-action" aria-current={pathname==='/admin'?'page':undefined}>AdministraciÃ³n</Link>}
    <button type="button" className="eigo-action eigo-exit" onClick={()=>void logout()}>Salir</button>
   </nav></div>
   <div className="eigo-header-row eigo-module-row"><nav className="eigo-module-links" aria-label="MÃ³dulos EIGO">
    {modules.map(module=><Link key={module.href} href={module.href} className="eigo-module-link" aria-current={selected(module.href)?'page':undefined}>{module.label}</Link>)}
   </nav></div>
  </>}
 </header>;
}
