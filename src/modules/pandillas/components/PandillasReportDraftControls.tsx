'use client';
import {useEffect,useRef,useState} from 'react';
import {requestReportDraft} from '../pandillasReportDraftClient';
import {PandillasReportPlateReceiptControls} from './PandillasReportPlateReceiptControls';
import {PandillasReportDocumentUploadControls} from './PandillasReportDocumentUploadControls';
import {reportDraftFieldsKey,type ReportDraftView} from '../pandillasReportDraftContract';
import type {PandillasReportPlan} from '../pandillasReportPlan';
import {reportGangIdsFromNames,reportGangNamesFromIds,type ReportGangOption} from '../pandillasReportGangSelection';
import {PandillasReportPreparationControls} from './PandillasReportPreparationControls';
import {PandillasReportAcquisitionControls} from './PandillasReportAcquisitionControls';
import {PandillasReportFinalGenerationControls} from './PandillasReportFinalGenerationControls';
import {PandillasReportSelectedGenerationControls} from './PandillasReportSelectedGenerationControls';
import {PandillasReportReceiptControls} from './PandillasReportReceiptControls';
import {PandillasReportTerritoryReviewControls} from './PandillasReportTerritoryReviewControls';
import {buildReportGangPalette} from '../pandillasReportPlan';
import {PandillasReportJointSelectionProvider} from './PandillasReportJointSelection';
import {PandillasReportJointSelectionSummary} from './PandillasReportJointDraftControls';
import {PandillasReportHypothesisControls} from './PandillasReportHypothesisControls';
import {PandillasReportProjectSelector} from './PandillasReportProjectSelector';
import {PandillasReportWorkflow,ReportActionHelp} from './PandillasReportWorkflow';
import {CONTEXT_INDICATORS,scinceContextWarning} from '../pandillasSocioeconomicContext';

/** Parent keys this component by project and identity. Late responses cannot apply
 * fields to another context, and a successful save never overwrites newer edits. */
type Props={projectId:string|null;value:PandillasReportPlan;onChange:(value:PandillasReportPlan)=>void;
  initialDraft?:ReportDraftView|null;
  onSaved?:(draft:ReportDraftView)=>void;
  selection:{gangs:readonly ReportGangOption[];names:readonly string[];onChange:(names:string[])=>void}};
export function PandillasReportDraftControls(props:Props){
 const [destination,setDestination]=useState<string|null>(null);
 useEffect(()=>{setDestination(null);},[props.projectId]);
 const projectId=props.projectId??destination;
 return <>{!props.projectId&&<PandillasReportProjectSelector value={destination} onChange={setDestination}/>}
  <DraftAtProject key={projectId??'NO_DESTINATION'} {...props} projectId={projectId}/></>;
}
function DraftAtProject({projectId,value,onChange,selection,initialDraft,onSaved}:Props) {
  const [remote,setRemote]=useState<ReportDraftView|null>(initialDraft??null),[known,setKnown]=useState(!!initialDraft),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const lease=useRef(0),controller=useRef<AbortController|null>(null),inFlight=useRef(false),current=useRef(value);
  current.current=value;
  const currentSelection=useRef(selection);currentSelection.current=selection;
  useEffect(()=>{if(initialDraft&&initialDraft.projectId===projectId){setRemote(initialDraft);setKnown(true);}},[initialDraft?.version,projectId]);
  useEffect(()=>()=>{lease.current++;controller.current?.abort();},[]);
  const query=async(save=false,apply=false)=>{
    if(!projectId||inFlight.current)return;
    if(save&&!known)return;
    inFlight.current=true;setBusy(true);setNotice('');
    const ticket=++lease.current,abort=new AbortController();controller.current=abort;
    const timeout=setTimeout(()=>abort.abort(),20000);
    const submitted=current.current;
    const submittedNames=[...currentSelection.current.names];
    let submittedIds:string[]=[];
    try {
      if(save)submittedIds=reportGangIdsFromNames(currentSelection.current.names,currentSelection.current.gangs);
      const draft=await requestReportDraft(projectId,abort.signal,save?{expectedVersion:remote?.version??0,plan:submitted,selectedGangIds:submittedIds}:undefined);
      if(ticket!==lease.current)return;
      setRemote(draft);setKnown(true);
      if(draft)onSaved?.(draft);
      if(apply&&draft) {
        if(JSON.stringify(current.current)!==JSON.stringify(submitted)||JSON.stringify(currentSelection.current.names)!==JSON.stringify(submittedNames)){
          setNotice('Hay cambios recientes sin guardar. No se sustituyeron los campos ni las pandillas.');return;
        }
        const names=reportGangNamesFromIds(draft.selectedGangIds,currentSelection.current.gangs);
        onChange(draft.plan);currentSelection.current.onChange(names);
        setNotice(`Campos y pandillas cargados desde la versión ${draft.version}.`);return;
      }
      let selectionChanged=false;
      if(save){try{selectionChanged=JSON.stringify(reportGangIdsFromNames(currentSelection.current.names,currentSelection.current.gangs))!==JSON.stringify(submittedIds);}catch{selectionChanged=true;}}
      setNotice(save?`Borrador guardado, versión ${draft!.version}.${JSON.stringify(current.current)!==JSON.stringify(submitted)||selectionChanged?' Hay cambios posteriores sin guardar.':''}`:
        draft?`Borrador disponible, versión ${draft.version}. Puede cargarlo para retomar sus campos.`:'No hay borrador guardado para su usuario en este proyecto.');
    }catch(error){if(ticket===lease.current){setKnown(false);setRemote(null);setNotice(abort.signal.aborted?'La consulta agotó su tiempo. Consulte de nuevo antes de guardar.':error instanceof Error&&['REPORT_DRAFT_SELECTION_UNAVAILABLE','REPORT_DRAFT_SELECTION_INVALID'].includes(error.message)?'No se pudo resolver toda la selección. Actualice el catálogo; los campos actuales se conservan.':error instanceof Error?error.message:'No se pudo consultar el borrador.');}}
    finally{clearTimeout(timeout);if(ticket===lease.current){inFlight.current=false;setBusy(false);}}
  };
  let savedMatches=false,inputKey='UNRESOLVED_SELECTION';
  try{const ids=reportGangIdsFromNames(selection.names,selection.gangs);inputKey=reportDraftFieldsKey(value,ids);
    savedMatches=!!remote&&reportDraftFieldsKey(remote.plan,remote.selectedGangIds)===inputKey;
  }catch{/* An unresolved selection cannot be presented as a saved execution plan. */}
  return <section aria-label="Guardado del borrador del informe" className="rounded border border-slate-700 p-3 text-sm text-slate-200 space-y-2">
    {remote?.reportIdentity&&<p className="font-semibold">Informe {remote.reportIdentity.folio}</p>}
    <PandillasReportWorkflow savedMatches={savedMatches}>
    <div className="space-y-3">
    <p className="text-xs text-slate-300">Configuración actual: {selection.names.length} pandillas · {value.selectedSources.length} fuentes.</p>
    <div className="flex flex-wrap gap-2">
      <button aria-busy={!!(busy)} type="button" disabled={!projectId||busy} onClick={()=>void query()} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Consultar borrador guardado</button><ReportActionHelp label="Consultar borrador">Comprueba la versión actual antes de guardar. No sustituye tus campos ni realiza barridos.</ReportActionHelp>
      <button aria-busy={!!(busy)} type="button" disabled={!projectId||busy||!known} onClick={()=>void query(true)} className="rounded bg-cyan-800 px-3 py-2 disabled:opacity-50">Guardar borrador</button><ReportActionHelp label="Guardar borrador">Guarda los campos, fuentes y pandillas actuales como una nueva revisión. Primero consulta la versión existente.</ReportActionHelp>
    </div>
    <details><summary className="cursor-pointer text-xs text-slate-400">Retomar una versión guardada</summary>
      <button aria-busy={!!(busy)} type="button" disabled={!projectId||busy||!remote} onClick={()=>void query(false,true)} className="rounded border border-slate-600 px-3 py-2 disabled:opacity-50">Cargar sus campos</button><ReportActionHelp label="Cargar campos">Recupera los campos y pandillas de la versión guardada. Si editaste durante la consulta, se conservan tus cambios.</ReportActionHelp>
    </details>
    {!projectId&&<p>Seleccione arriba el proyecto del informe para habilitar el guardado. Los campos actuales se conservan.</p>}
    {projectId&&!known&&!busy&&<p className="text-xs text-slate-400">Consulte primero la versión guardada para evitar sobrescribir cambios de otra pestaña.</p>}
    <p role="status" aria-live="polite">{busy?'Procesando borrador…':notice}</p>
    <details className="rounded border border-slate-700 p-3"><summary className="cursor-pointer">Documentos de apoyo (opcional)</summary>
      <PandillasReportDocumentUploadControls projectId={projectId} version={remote?.version??null} inputKey={inputKey} savedMatches={savedMatches} disabled={busy||!known} sourceSelected={value.selectedSources.includes('documents')}/>
    </details>
    </div>
    <div><PandillasReportTerritoryReviewControls projectId={projectId} version={remote?.version??null} inputKey={inputKey} savedMatches={savedMatches} disabled={busy||!known} palette={buildReportGangPalette(selection.gangs)}/></div>
    <div><PandillasReportPreparationControls projectId={projectId} version={remote?.version??null} inputKey={inputKey}
      savedMatches={savedMatches} disabled={busy||!known}
      gangLabels={Object.fromEntries(selection.gangs.filter(g=>g.id).map(g=>[g.id!,g.nombre]))}/></div>
    <div><PandillasReportAcquisitionControls selectedSources={value.selectedSources} gangCount={selection.names.length} projectId={projectId} version={remote?.version??null} inputKey={inputKey} savedMatches={savedMatches} disabled={busy||!known||!!(value.areaClassifications&&value.selectedSources.includes('scince')&&scinceContextWarning(value.sourceInstructions.scince??'',CONTEXT_INDICATORS))}/></div>
    <div className="space-y-3">
    {projectId&&remote&&known&&savedMatches&&!busy?<PandillasReportJointSelectionProvider key={JSON.stringify([projectId,remote.version,inputKey])} projectId={projectId} version={remote.version}>
      <PandillasReportReceiptControls projectId={projectId} version={remote.version} inputKey={inputKey} savedMatches={savedMatches} disabled={false}/>
      <details className="rounded border border-slate-700 p-3"><summary className="cursor-pointer">Revisión y documentos del informe</summary>
      <PandillasReportHypothesisControls projectId={projectId} version={remote.version} text={remote.plan.initialHypothesis}/>
      <PandillasReportPlateReceiptControls projectId={projectId} version={remote.version} inputKey={inputKey} savedMatches={savedMatches} disabled={false}/>
      <PandillasReportJointSelectionSummary/>
      <PandillasReportSelectedGenerationControls/>
      <PandillasReportFinalGenerationControls projectId={projectId} version={remote.version} inputKey={inputKey} savedMatches={savedMatches} disabled={busy||!known}/>
      </details>
    </PandillasReportJointSelectionProvider>:<p>Consulte y guarde los campos actuales para seleccionar insumos del borrador conjunto.</p>}
    </div>
    </PandillasReportWorkflow>
  </section>;
}
