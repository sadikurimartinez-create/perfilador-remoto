'use client';
import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '@/context/AuthContext';
import {CAT148_MANDATE,CAT148_FOLIO,CAT148_BASIS,createWriteAssistance,parseAssistanceFragment,assistanceFragment,type AssistanceState} from '../pandillasWriteAssistance';
const path='/pandillas/administracion-write';
const actionClass='my-3 block w-full rounded-lg border border-sky-400 bg-sky-700 px-4 py-3 text-left font-bold text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:border-slate-600 disabled:bg-slate-800 disabled:text-slate-400';
const enrollmentCommand='& "$env:USERPROFILE\\.codex\\visualizations\\2026\\10\\05\\01a10ddb-c8a7-7d43-a37c-840e13dcce00\\mandatos-cat148-revision\\enroll-admin-compensation.ps1" -ChoosePreparationFile';
export function PandillasWriteAssistance({actor}:{actor:{id:string;username:string}}){
 const {user,loading}=useAuth();
 const [state,setState]=useState<AssistanceState>({phase:'READY'}),[ready,setReady]=useState(false),[confirmed,setConfirmed]=useState(false),[message,setMessage]=useState(''),[clock,setClock]=useState(Date.now());
 const [fragment,setFragment]=useState<string|null>(null);
 const flow=useRef<ReturnType<typeof createWriteAssistance>|null>(null);
 const matching=!!user&&String(user.id)===actor.id&&user.username===actor.username;
 useEffect(()=>{
  // A hash-only navigation does not remount this page. Listen even before a handoff exists.
  const update=()=>{
   flow.current?.close();flow.current=null;
   setReady(false);setConfirmed(false);setState({phase:'READY'});setMessage('');
   setFragment(window.location.hash);
  };
  update();window.addEventListener('hashchange',update);
  return()=>window.removeEventListener('hashchange',update);
 },[]);
 useEffect(()=>{
  if(loading||fragment===null)return;
  setReady(false);setConfirmed(false);setState({phase:'READY'});setMessage('');
  if(!matching){flow.current?.close();setReady(false);setMessage('La sesión cambió. Cierra esta ayuda y vuelve a abrirla desde tu sesión personal.');return;}
  const seed=parseAssistanceFragment(fragment);
  if(!seed){setMessage('Abre esta ayuda desde la pandilla seleccionada o desde el enlace entregado al ejecutor.');return;}
  const next=createWriteAssistance(seed,{now:Date.now,notify:setState,request:async(body,signal)=>{
   const response=await fetch('/api/pandillas/dossier/write',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   return {status:response.status,body:await response.json()};
  }});flow.current=next;setState(next.current());setReady(true);
  const timer=setInterval(()=>setClock(Date.now()),1000);
  return()=>{next.close();clearInterval(timer);};
 },[loading,matching,actor.id,actor.username,fragment]);
 const administrator=actor.username==='admin',executor=actor.username==='Mendoza';
 const seconds=state.startedAt===undefined?null:Math.max(0,Math.ceil((300000-clock+state.startedAt)/1000));
 const active=!loading&&ready&&matching&&state.phase!=='BUSY'&&(seconds===null||seconds>0);
 const copy=async(value:string)=>{try{await navigator.clipboard.writeText(value);setMessage('Copiado.');}catch{setMessage('No se pudo copiar. Selecciona el texto mostrado y cópialo.');}};
 const download=()=>{
  if(!active)return;const value=flow.current?.preparation();if(!value)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='CAT148-preparacion-'+value.approvalReference+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const readReceipt=async(file?:File)=>{
  if(!file)return;if(file.size>16384){setMessage('El archivo excede el límite permitido.');return;}
  try{const ok=flow.current?.acceptEnrollment(JSON.parse(await file.text()));setMessage(ok?'El recibo local coincide con esta solicitud. No es una certificación de autenticidad.':'El recibo no corresponde a esta preparación o no confirma la inscripción. No ejecutes.');}catch{setMessage('No se pudo leer el recibo JSON.');}
 };
 const execute=()=>{if(!confirmed||!window.confirm('Esta operación concederá WRITE a admin sobre toda la custodia aprobada. ¿Deseas ejecutarla personalmente?'))return;void flow.current?.execute(true);};
 const handoff=state.approvalReference&&state.startedAt!==undefined?path+'#'+assistanceFragment({approvalReference:state.approvalReference,startedAt:state.startedAt}):'';
 return <section className="mx-auto max-w-3xl space-y-5 rounded-xl border border-slate-700 bg-slate-900 p-6">
  <h1 className="text-2xl font-bold">Autorización WRITE — ayuda local</h1>
  <p>Sesión actual: <strong>{actor.username}</strong>. Mantén abierta la ventana original de Pandillas.</p>
  <p>Esta ayuda usa el circuito institucional existente. Cada botón requiere una acción humana; el servidor verifica sesión, ámbito, mandato y vigencia.</p>
  <details><summary>Referencias de la operación</summary><p>Mandato: {CAT148_MANDATE}</p><p>Folio base: {CAT148_FOLIO}</p><p className="break-all">Evidencia: {CAT148_BASIS}</p><p>WRITE corresponde a admin y abarca la custodia aprobada, no únicamente la pandilla visible.</p></details>
  {seconds!==null&&<p role="timer">Tiempo orientativo restante: {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}. El servidor puede rechazar antes si caduca la selección.</p>}
  {seconds===0&&<p role="alert" className="rounded-lg border border-red-400 bg-red-950 p-4 font-bold text-red-100">Solicitud vencida. No descargues ni selecciones archivos para esta solicitud. No continúes ni repitas automáticamente.</p>}
  {administrator&&<>
   <h2 className="text-xl font-bold">Admin: solicitar y aprobar</h2>
   <p>Antes de solicitar, deja lista la sesión independiente de Mendoza y PowerShell. No cierres ni cambies la selección original.</p>
   <button type="button" className={actionClass} disabled={!active||state.phase!=='READY'} onClick={()=>void flow.current?.capture()}>1. Crear solicitud</button>
   {state.phase==='PROPOSED'&&<><p>Solicitud preparada; todavía no concede WRITE.</p>
    <label className="block rounded border border-slate-600 p-3"><input disabled={!active} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Adopto personalmente la aprobación conforme al mandato y evidencia indicados.</label>
    <button type="button" className={actionClass} disabled={!active||!confirmed} onClick={()=>void flow.current?.approve(confirmed)}>2. Aprobar esta solicitud</button></>}
   {state.phase==='APPROVED'&&<><p>Aprobación recibida. Entrega este enlace a la ventana de Mendoza, sin cerrar esta ventana.</p>
    <input aria-label="Enlace para Mendoza" readOnly value={typeof window==='undefined'?handoff:window.location.origin+handoff} className="w-full bg-slate-800 p-2"/>
    <button type="button" className={actionClass} onClick={()=>void copy(window.location.origin+handoff)}>3. Copiar enlace para Mendoza</button></>}
  </>}
  {executor&&<>
   <h2 className="text-xl font-bold">Mendoza: preparar y ejecutar</h2>
   <button type="button" className={actionClass} disabled={!active||state.phase!=='APPROVED'} onClick={()=>void flow.current?.prepare()}>1. Preparar ejecución</button>
   {state.phase==='PREPARED'&&<><button type="button" className={actionClass} disabled={!active} onClick={download}>2. Descargar referencias para PowerShell</button>
    <p>El botón 2 descarga «CAT148-preparacion-{state.approvalReference}.json». Si Chrome pregunta dónde guardarlo, elige Descargas y pulsa Guardar. Ese archivo se selecciona en PowerShell, no en el paso 4.</p>
    <p>En otra ventana de PowerShell ejecuta este comando y selecciona el archivo que acabas de descargar. La operación inscribe una vinculación; no concede WRITE.</p>
    <p>Si dejaste una ventana de PowerShell esperando referencias antiguas, cancela esa espera con Ctrl+C. No detengas la ventana donde corre el servidor.</p>
    <pre className="whitespace-pre-wrap break-all rounded border border-slate-600 bg-slate-950 p-3">{enrollmentCommand}</pre><button type="button" className={actionClass} disabled={!active} onClick={()=>void copy(enrollmentCommand)}>3. Copiar comando PowerShell</button>
    <p>PowerShell pedirá escribir INSCRIBIR SOLO COMPENSACION CAT148 y tu contraseña protegida. No envíes esa contraseña al chat.</p>
    <p>Cuando confirme ENROLLED_VERIFIED se abrirá la carpeta del recibo. Arrastra «assistant-receipt.json» al selector de archivo que aparece debajo, o selecciónalo desde esa carpeta.</p>
    <label className="my-4 block rounded-lg border border-slate-600 p-4"><strong className="mb-3 block">4. Cargar recibo — solo después de confirmar la inscripción en PowerShell</strong><input disabled={!active} aria-label="Recibo de inscripción local" type="file" accept=".json,application/json" onChange={e=>void readReceipt(e.target.files?.[0])}/></label></>}
   {state.phase==='ENROLLED'&&<><p>El recibo local coincide. La autorización institucional sigue siendo comprobada por el servidor.</p>
    <label className="block rounded border border-slate-600 p-3"><input disabled={!active} type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Soy el ejecutor personal de esta operación y confirmo la concesión concreta de WRITE a admin.</label>
    <button type="button" className={actionClass} disabled={!active||!confirmed} onClick={execute}>5. Ejecutar concesión WRITE</button></>}
  </>}
  {!administrator&&!executor&&<p>Esta ayuda local corresponde a las sesiones designadas de admin y Mendoza. Tu rol general no sustituye el mandato.</p>}
  {state.approvalReference&&<p className="break-all">Solicitud: {state.approvalReference}</p>}
  {state.phase==='BUSY'&&<p role="status">Operación en curso. No vuelvas a pulsar ni cierres esta ventana.</p>}
  {state.phase==='APPLIED'&&<p role="status">Respuesta del servidor: {state.code}. Vuelve a admin para comprobar el diagnóstico WRITE. No se guardaron integrantes.</p>}
  {['STOPPED','UNCERTAIN'].includes(state.phase)&&<p role="alert">Detenido: {state.code}. No repitas la solicitud; conserva las referencias para consulta y reconciliación.</p>}

  {message&&<p role="status">{message}</p>}
 </section>;
}
