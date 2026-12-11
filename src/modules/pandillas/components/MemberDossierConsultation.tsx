'use client';
import React, { useEffect, useState } from 'react';
import { dossierWordErrorMessage, type MemberDossierView } from '../memberDossierView';


export type MemberWriteDiagnostic = 'NO_SESSION'|'NO_WRITE_PROJECT'|'WRITE_PENDING'|'WRITE_DENIED'|'WRITE_CHECK_FAILED'|'WRITE_SCOPE_STALE'|'MASTER_NOT_SELECTED'|'MASTER_SCOPE_MISMATCH'|'WRITE_READY';
/** Boolean-only projection: never returns identifiers or acts as authorization. */
export function memberWriteDiagnostic(state:{hasSession:boolean;hasWriteProject:boolean;hasMaster:boolean;masterMatches:boolean;authorizationPresent:boolean;scopeCurrent:boolean;allowed:boolean;checkFailed:boolean}):MemberWriteDiagnostic {
  if(!state.hasSession)return 'NO_SESSION';
  if(!state.hasMaster)return 'MASTER_NOT_SELECTED';
  if(!state.masterMatches)return 'MASTER_SCOPE_MISMATCH';
  if(!state.hasWriteProject)return 'NO_WRITE_PROJECT';
  if(!state.authorizationPresent)return 'WRITE_PENDING';
  if(!state.scopeCurrent)return 'WRITE_SCOPE_STALE';
  if(state.checkFailed)return 'WRITE_CHECK_FAILED';
  return state.allowed?'WRITE_READY':'WRITE_DENIED';
}
const diagnosticCodes:readonly MemberWriteDiagnostic[]=['NO_SESSION','NO_WRITE_PROJECT','WRITE_PENDING','WRITE_DENIED','WRITE_CHECK_FAILED','WRITE_SCOPE_STALE','MASTER_NOT_SELECTED','MASTER_SCOPE_MISMATCH','WRITE_READY'];
export function localMemberWriteDiagnostics(hostname:string):boolean {
  return process.env.NODE_ENV==='development'&&['localhost','127.0.0.1','[::1]','::1'].includes(hostname);
}

const writeReasons=['PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_ROLE_UNSUPPORTED','PROJECT_ACCESS_INVALID_PROJECT_ID','PROJECT_ACCESS_ACTION_UNSUPPORTED','PROJECT_ACCESS_RECONCILIATION_REQUIRED','PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_DENIED','PROJECT_ACCESS_PROJECT_NOT_FOUND','PROJECT_ACCESS_PROJECT_DELETED','PROJECT_ACCESS_PROJECT_INACCESSIBLE','PROJECT_ACCESS_UNAVAILABLE','WRITE_REASON_UNKNOWN'];
function MemberWriteDiagnosticNotice({code,reason}:{code?:MemberWriteDiagnostic;reason?:string}) {
  const [localDiagnostics,setLocalDiagnostics]=useState(false);
  useEffect(()=>{setLocalDiagnostics(localMemberWriteDiagnostics(window.location.hostname));},[]);
  return localDiagnostics && code && diagnosticCodes.includes(code) ? <p role="status" className="text-xs text-amber-300">WRITE_DIAGNOSTIC: {code}{code==='WRITE_DENIED' ? <span> — WRITE_REASON: {reason && writeReasons.includes(reason)?reason:'WRITE_REASON_UNKNOWN'}</span> : null}</p> : null;
}

export function MemberDossierPanel({ formOpen, onRegister, view, onWord, onClear, children, registerDisabled = false, writeDiagnostic, writeReason, gallery }: {
  formOpen: boolean; onRegister: () => void; view: MemberDossierView | null; gallery?:React.ReactNode;
  onWord: () => Promise<void>; onClear: () => void; children: React.ReactNode; registerDisabled?: boolean; writeDiagnostic?: MemberWriteDiagnostic; writeReason?: string;
}) {
  return formOpen ? <>{children}</> : <>
    <button disabled={registerDisabled} onClick={onRegister} className="px-4 py-2 rounded-lg border border-sky-700 text-sky-300 text-xs font-bold">+ REGISTRAR NUEVO INTEGRANTE</button>
    <MemberWriteDiagnosticNotice code={writeDiagnostic} reason={writeReason} />
    <MemberDossierConsultation view={view} onWord={onWord} onClear={onClear} />
    {view&&gallery}
  </>;
}

export function MemberDossierConsultation({ view, onWord, onClear }: { view: MemberDossierView | null; onWord: () => Promise<void>; onClear: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (!view) return <p className="py-12 text-center text-slate-400">Seleccione un integrante para consultar su ficha.</p>;
  return <article aria-label="Ficha de consulta del integrante" className="space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs text-sky-400 uppercase">Previsualización de ficha</p><h3 className="font-bold text-xl text-slate-100">{view.name}</h3><p className="text-slate-400">{view.gangName}</p></div>
      <button type="button" onClick={onClear} className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">← Volver al dossier</button>
    </header>
    {view.photos.slice(0, 1).map(photo => <figure key={photo.url}><figcaption className="text-xs uppercase text-slate-400 mb-2">{photo.label}</figcaption><img src={photo.url} alt={`${photo.label}: ${view.name}`} referrerPolicy="no-referrer" className="max-h-64 max-w-full object-contain rounded-lg" /></figure>)}
    {view.sections.map(section => <section key={section.title}><h4 className="font-bold text-sky-300 border-b border-slate-800 pb-2 mb-2">{section.title}</h4><dl className="space-y-2">{section.fields.map(field => <div key={field.label} className="grid grid-cols-1 sm:grid-cols-3 gap-1"><dt className="text-xs text-slate-400">{field.label}</dt><dd className="sm:col-span-2 text-sm text-slate-200 whitespace-pre-wrap break-words">{field.value}</dd></div>)}</dl></section>)}
    {view.photos.length > 1 && <section><h4 className="font-bold text-sky-300 mb-2">Otras fotografías asociadas</h4><div className="grid grid-cols-2 gap-3">{view.photos.slice(1).map(photo => <figure key={photo.url}><img src={photo.url} alt={`Fotografía asociada: ${view.name}`} referrerPolicy="no-referrer" className="max-h-48 max-w-full object-contain" /></figure>)}</div></section>}
    <div className="flex flex-wrap gap-3"><button aria-busy={busy} disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await onWord(); } catch (error) { setError(dossierWordErrorMessage(error)); } finally { setBusy(false); } }} className="bg-sky-500 rounded-lg px-4 py-2 text-slate-950 font-bold disabled:opacity-50">{busy ? 'PREPARANDO FICHA…' : 'FICHA INDIVIDUAL · WORD / PDF'}</button><button type="button" onClick={onClear} className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800">← Volver al dossier</button></div>
    {error && <p role="alert" className="text-amber-300 text-sm">{error}</p>}
  </article>;
}
