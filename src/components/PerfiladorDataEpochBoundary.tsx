'use client';
import React,{useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import {useAuth} from '@/context/AuthContext';
import {reconcilePerfiladorDataEpoch} from '@/services/perfiladorDataEpochClient';
export function PerfiladorDataEpochBoundary({children}:{children:React.ReactNode}){
 const {user,loading}=useAuth(),path=usePathname(),[state,setState]=useState<{actor:string;ready:boolean;active:boolean;error:string}>({actor:'',ready:false,active:false,error:''}),[retry,setRetry]=useState(0);
 const actor=user?String(user.id):'',casePage=path==='/'||path?.startsWith('/perfilador')||path?.startsWith('/project');
 useEffect(()=>{if(!actor||loading)return;let current=true,running=false;const run=async()=>{if(running)return;running=true;try{const result=await reconcilePerfiladorDataEpoch();if(current)setState({actor,ready:true,active:result.active,error:''});}catch(error){if(current)setState(previous=>({...previous,actor,error:error instanceof Error?error.message:'No se pudo verificar la disponibilidad.'}));}finally{running=false;}};void run();window.addEventListener('focus',run);return()=>{current=false;window.removeEventListener('focus',run);};},[actor,loading,retry]);
 if(!actor||loading)return <>{children}</>;
 if(casePage&&(state.actor!==actor||!state.ready||state.active))return <section role="status" className="m-4 rounded-lg border p-4"><p>{state.active?'La captura de expedientes está pausada durante la purga autorizada. Los demás módulos permanecen disponibles.':state.error||'Comprobando los expedientes y borradores de este dispositivo…'}</p>{state.error||state.active?<button type="button" className="mt-3 rounded border px-3 py-2" onClick={()=>setRetry(value=>value+1)}>Actualizar estado</button>:null}</section>;
 return <>{children}</>;
}
