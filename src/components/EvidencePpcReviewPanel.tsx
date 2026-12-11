"use client";
import {savedImageContext} from "@/utils/savedImageContext";
import {PerfiladorHumanFindingForm} from "./PerfiladorHumanFindingForm";
import {PowerUpsModule} from "./powerups/PowerUpsModule";
import React, { useRef, useState } from "react";
import { perfiladorEvidence } from '@/utils/perfiladorEvidenceScope';
import { useProject } from "@/context/ProjectContext";
import { reviewInstitutionalEvidence } from "@/lib/institutionalGeointEntityActions";
import type { HumanValidationAction } from "@/utils/humanValidationPolicy";
import { createEvidenceReviewSubmission, evidenceImageReference, ppcReviewDisplayStatus, reviewStateLabels, reviewVersion, photoReviewContext } from "@/utils/institutionalEvidenceReview";
import { hasStreetViewProvenance } from "@/utils/visualEvidenceEngine/streetViewCollector";
import { isCertifiedR4PhotoEvidence, isCertifiedR4FinalReview, resolveCertifiedR4PpcImage } from '@/utils/certifiedR4PhotoReview';
type PhotoOtherActions=React.ReactNode|((onDraftSaved:(context:string)=>void)=>React.ReactNode);

export function PhotoPpcReviewPanel() {
  const { project, album, isReadOnly,loadProject } = useProject();
  if (!project) return null;
  return <section aria-label="Revisión PPC de fotografías" className="mb-6 space-y-3 border-t border-slate-700 pt-4">
    <h3 className="font-semibold text-slate-200">Revisión PPC de fotografías</h3>
    <p className="text-xs text-slate-400">Contextualizar y seleccionar para publicación no implica aprobación humana.</p>
    {perfiladorEvidence(album).filter(item => !item.deleted && !hasStreetViewProvenance(item)).map(item =>
      <PhotoContextReview key={`${project.id}:${item.id}:${reviewVersion(item)}`} projectId={project.id}
        item={{...item,reviewTarget:{source:item.sourceDocumentId?'DOCUMENT_PHOTO':'PHOTO',id:item.sourceDocumentId||item.id}}} readOnly={isReadOnly} onRegistered={()=>loadProject(project.id)}/>)}
  </section>;
}

export function PhotoContextReview({projectId,item,readOnly,onRegistered,integrated=false,imageAvailable,onConfirmed,otherActions}:{projectId:string;item:any;readOnly:boolean;onRegistered:()=>Promise<void>;integrated?:boolean;imageAvailable?:boolean;onConfirmed?:(record:any)=>void;otherActions?:PhotoOtherActions}){
 const [confirmed,setConfirmed]=useState<any>(null),baseline=useRef(photoReviewContext(item));
 const persistedContext=useRef(photoReviewContext(item));
 const current=confirmed&&photoReviewContext(confirmed)===photoReviewContext(item)?confirmed:item;
 const target={...current,reviewTarget:current.reviewTarget||{source:current.sourceDocumentId?'DOCUMENT_PHOTO':'PHOTO',id:current.sourceDocumentId||current.id}};
 const unchanged=photoReviewContext(current)===baseline.current&&persistedContext.current===baseline.current;
 return <EvidencePpcReviewCard projectId={projectId} item={target} readOnly={readOnly} allowContextSave={integrated} hideImage={integrated} imageAvailable={imageAvailable} onConfirmed={record=>{baseline.current=photoReviewContext(record);persistedContext.current=photoReviewContext(record);setConfirmed(record);onConfirmed?.(record);void onRegistered().then(()=>window.dispatchEvent(new CustomEvent("perfilador:workflow-changed",{detail:{projectId}}))).catch(()=>window.dispatchEvent(new CustomEvent("perfilador:workflow-changed",{detail:{projectId}})));}}
 otherActions={onDraftSaved=><>{typeof otherActions==='function'?otherActions(context=>{persistedContext.current=context.trim();onDraftSaved(context);}):otherActions}{!integrated&&<details className="rounded border border-slate-700 p-3"><summary>Vincular contexto como observación para el informe (opcional)</summary>{unchanged?<PerfiladorHumanFindingForm projectId={projectId} item={target} readOnly={readOnly} onRegistered={onRegistered}/>:<p className="mt-2 text-sm">Guarda y confirma el contexto actual antes de vincularlo como observación. No necesitas escribirlo de nuevo.</p>}</details>}</>}/>;
}

export function EvidencePpcReviewCard({ projectId, item, readOnly, onConfirmed, save = reviewInstitutionalEvidence,allowContextSave=false,hideImage=false,imageAvailable,otherActions }: {
  projectId: string; item: any; readOnly: boolean; onConfirmed?: (record: any) => void;
  save?: typeof reviewInstitutionalEvidence;
  allowContextSave?:boolean;hideImage?:boolean;imageAvailable?:boolean;otherActions?:PhotoOtherActions;
}) {
  const [confirmed, setConfirmed] = useState<any>(null);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [inspect, setInspect] = useState(!isCertifiedR4PhotoEvidence(item));
  const [availability, setAvailability] = useState(isCertifiedR4PhotoEvidence(item)?"Disponibilidad aún no comprobada":"Cargando imagen");
  const [imageRetry,setImageRetry]=useState(0);
  const [resolvedImage, setResolvedImage] = useState('');
  const resolution = useRef(0);
  const scope = `${projectId}/${item.id}`;
  const currentScope = useRef(scope); currentScope.current = scope;
  const submission = useRef(createEvidenceReviewSubmission(save));
  const baselineContext=useRef(photoReviewContext(item));
  const reviewedContext=useRef(photoReviewContext(item));
  const confirmedCurrent=confirmed&&(!allowContextSave||photoReviewContext(confirmed)===photoReviewContext(item)&&baselineContext.current===reviewedContext.current);
  const current = confirmedCurrent ? confirmed : item;
  const storedContext=allowContextSave?photoReviewContext(current):savedImageContext(current);
  const contextChanged=allowContextSave&&(storedContext!==reviewedContext.current||baselineContext.current!==reviewedContext.current);
  const newCapture=current.requiresContext===true;
  const status = contextChanged?'PENDING_REVIEW':ppcReviewDisplayStatus(current);
  const certified = isCertifiedR4PhotoEvidence(current);
  const finalReview = isCertifiedR4FinalReview(current);
  const image = certified ? resolvedImage : evidenceImageReference(current);
  const canSeeImage=hideImage?imageAvailable===true:availability==='DISPONIBLE';
  const photoNeedsImage=['PHOTO','DOCUMENT_PHOTO'].includes(current.reviewTarget?.source);
  const approvalBlocked=photoNeedsImage&&!canSeeImage||allowContextSave&&(storedContext.length<10);
  async function inspectImage() {
    setInspect(true);
    if (!certified) { setImageRetry(value=>value+1);setAvailability('Cargando imagen'); return; }
    const attempt = ++resolution.current;
    setResolvedImage(''); setAvailability('Cargando imagen');
    try {
      const url = await resolveCertifiedR4PpcImage(projectId, current.sourceDocumentId || current.id);
      if (attempt === resolution.current && scope === currentScope.current) setResolvedImage(url);
    } catch { if (attempt === resolution.current && scope === currentScope.current) setAvailability('NO_DISPONIBLE'); }
  }
  async function decide(action: HumanValidationAction) {
    const decisionComment=comment.trim()||(action==='APPROVE'?(allowContextSave?'Imagen y contexto revisados por la persona responsable.':storedContext):'');
    if (readOnly || finalReview || saving || confirmedCurrent || !decisionComment || !current.reviewTarget || submission.current.isPending()||action==='APPROVE'&&approvalBlocked) return;
    setSaving(true); setError(false);
    try {
      await submission.current.submit({ projectId, ...current.reviewTarget, action, comment:decisionComment, expectedReview: reviewVersion(current),...(allowContextSave?{...(action==='APPROVE'?{includeContextInReport:true}:{}),contextualization:{text:storedContext,expectedSavedContext:baselineContext.current}}:{}) }, result => {
        if(scope!==currentScope.current)return;
        baselineContext.current=photoReviewContext(result);reviewedContext.current=photoReviewContext(result);setConfirmed(result); onConfirmed?.(result);
      });
    } catch { setError(true); }
    finally { setSaving(false); }
  }
  const decisionButton=(action:HumanValidationAction,label:string)=><button key={action} type="button" className={action==='APPROVE'?'rounded bg-cyan-700 px-4 py-3 font-semibold disabled:opacity-50':'rounded border border-slate-600 px-3 py-2 disabled:opacity-50'} disabled={readOnly||saving||!(comment.trim()||(action==='APPROVE'?storedContext:''))||Boolean(confirmedCurrent)||action==='APPROVE'&&approvalBlocked} onClick={()=>decide(action)}>{saving?'Guardando…':action==='APPROVE'?(allowContextSave?(confirmedCurrent?'Contexto incorporado al informe':'Guardar contexto y agregar al informe'):newCapture?'Guardar contexto y validar captura':current.reviewTarget?.source==='STREETVIEW_FINDING'?'Validar observación':'Validar imagen con su contexto guardado'):label}</button>;
  return <article className="rounded-lg border border-slate-700 p-3 space-y-2 text-sm text-slate-200">
    {!allowContextSave&&<p>{hasStreetViewProvenance(current) || ["TACTICAL_STREET_VIEW", "STREETVIEW_FINDING"].includes(current.reviewTarget?.source) ? "Imagen Street View" : "Fotografía del expediente"}</p>}
    <p role="status">{allowContextSave?(status==='APPROVED'?(current.reportContextObservationRef?'Contexto confirmado e incorporado al informe':'Imagen confirmada. Incorpora su contexto con el botón de abajo.'):contextChanged?'Contexto con cambios pendientes de guardar.':'Revisión: '+reviewStateLabels[status]):'Revisión: '+reviewStateLabels[status]}</p>
    {!allowContextSave&&<>
    <p className="text-xs text-slate-400">Fuente: {current.sourceProvider || current.fuente || current.gpsSource || "No acreditada"} · Fecha: {String(current.streetViewMetadata?.captureDate || current.createdAt || current.fechaCreacion || "No acreditada")}</p>
    {current.validatedAt && <p className="text-xs">Revisión: {current.validatedBy?.name || current.validatedBy?.username || current.validatedBy?.id || "Identidad institucional"} · {current.validatedAt}</p>}
    {current.validationComment && <p className="text-xs">Motivo: {current.validationComment}</p>}
    {finalReview && <p className="text-xs">Decisión institucional certificada. Revisión cerrada. · {current.validationSource}</p>}</>}
    {!hideImage&&<><button type="button" onClick={inspectImage} disabled={!certified && !image}>{certified?'Ver imagen':'Recargar imagen'}</button>
    {inspect && image && <><img key={imageRetry} src={image} alt="Recurso en revisión PPC" loading="lazy" referrerPolicy="no-referrer"
      onLoad={() => setAvailability("DISPONIBLE")} onError={() => setAvailability("NO_DISPONIBLE")} className="w-full min-h-[280px] max-h-[70vh] rounded bg-black object-contain"/><a href={image} target="_blank" rel="noreferrer" className="inline-block underline">Abrir imagen a tamaño completo</a></>}
    <p className="text-xs">{availability}</p></>}
    {hideImage&&!canSeeImage&&<p className="text-sm text-amber-200">{imageAvailable===false?'No se pudo cargar la imagen. Reabre el expediente o revisa el archivo antes de validarla.':'Espera a que cargue la imagen para poder validarla.'}</p>}
    {storedContext&&!hideImage&&<div className="rounded border border-slate-600 p-2"><p className="font-semibold">Contexto guardado</p><p className="whitespace-pre-wrap">{storedContext}</p><p className="text-xs">Se conserva el contexto registrado. Validar la imagen no exige contextualizarla otra vez.</p></div>}
    {allowContextSave&&storedContext.length<10&&<p className="text-sm">Escribe un contexto de al menos 10 caracteres en el campo de la imagen.</p>}
    {!finalReview&&<>
    {!storedContext&&!allowContextSave&&<label className="block">{newCapture?'Contextualizar nueva captura GEOINT':'Motivo de la revisión'}
      <textarea value={comment} disabled={readOnly||saving} onChange={e=>setComment(e.target.value)} className="block w-full bg-slate-950"/>
    </label>}
    {newCapture&&!allowContextSave&&<PowerUpsModule isReadOnly={readOnly||saving} insumoText={comment} insumoId={current.id} insumoName="Nueva captura GEOINT.jpg" fileUrl={image} mimeType="image/jpeg" onApplyPowerUp={text=>setComment(previous=>[previous,text].filter(Boolean).join('\n'))}/>}
    <div>{decisionButton('APPROVE','Aprobar')}</div>
    {allowContextSave&&<p className="text-xs text-slate-400">Al pulsar confirmas la imagen y su contexto para el informe. Las coordenadas son opcionales.</p>}</>}
    <details data-photo-other-actions className="rounded border border-slate-700 p-3"><summary>Otras acciones</summary><fieldset disabled={saving} className="mt-3 space-y-3">
    {typeof otherActions==='function'?otherActions(context=>{baselineContext.current=context.trim();}):otherActions}
    {!finalReview&&<details className="rounded border border-slate-700 p-3"><summary>Rechazar o solicitar corrección</summary><p className="mt-2 text-xs text-slate-400">Completa un motivo solo si necesitas rechazar la imagen o solicitar una corrección.</p><label className="mt-2 block">Motivo<textarea aria-label="Motivo adicional de revisión" value={comment} disabled={readOnly||saving} onChange={e=>setComment(e.target.value)} className="block min-h-[90px] w-full rounded border border-slate-600 bg-slate-950 p-2"/></label><div className="mt-3 flex flex-wrap gap-3">{decisionButton('REJECT','Rechazar')}{decisionButton('RETURN_FOR_REANALYSIS',allowContextSave?'Solicitar corrección':'Devolver para reanálisis')}</div></details>}
    {allowContextSave&&<div className="space-y-1 text-xs text-slate-400"><p>Fuente: {current.sourceProvider || current.fuente || current.gpsSource || 'No acreditada'} · Fecha: {String(current.streetViewMetadata?.captureDate || current.createdAt || current.fechaCreacion || 'No acreditada')}</p>
    {current.validatedAt&&<p>Revisión: {current.validatedBy?.name || current.validatedBy?.username || current.validatedBy?.id || 'Identidad institucional'} · {current.validatedAt}</p>}
    {current.validationComment&&<p>Motivo registrado: {current.validationComment}</p>}
    {finalReview&&<p>Decisión institucional certificada. Revisión cerrada. · {current.validationSource}</p>}</div>}
    </fieldset></details>
    {error && <p role="alert">No se confirmó la revisión. Recargue y verifique el estado antes de reintentar.</p>}
  </article>;
}
