"use client";
import "./miningInterface.css";
import {withAnalysisRequestTimeout} from './requestTimeout';
import {prepareGovernedDocument} from '@/utils/documentGovernanceClient';
import {useMiningInteractions} from "./useMiningInteractions";
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import {downloadAnalysisFile} from './downloadFile';
import {MINING_MAX_FILE_BYTES} from '@/modules/incidence-analysis/filePolicy';
import {miningBrowserFileHash} from '@/modules/incidence-analysis/browserFileHash';
import type {AnalysisAttachment} from '@/modules/incidence-analysis/model';
import {AnalysisAttachmentCard} from './AnalysisAttachmentCard';
import {availableWorkflowStep,printableReport,workflowIssues,prepareAttachmentDefaults,mayPrepareAutomatically,chooseCorpusScope,suggestedProductPurpose,suggestedCrossing,type WorkflowStep,type WorkflowIssue,type FileInspection} from '@/modules/incidence-analysis/workflow';
import {actuationSummary} from '@/modules/incidence-analysis/actuationSummary';
import {reviewAction,validateSummaryAndGenerate} from '@/modules/incidence-analysis/reviewFlow';
import {AnalysisReviewNotice} from './AnalysisReviewNotice';
import {CorpusSourcePicker} from './CorpusSourcePicker';
import {MAX_CORPUS_SOURCES,corpusScopeLabel,type CorpusOption} from '@/modules/incidence-analysis/corpusSelection';
import { AnalysisHelpButton as Action } from './AnalysisHelpButton';
import { PRODUCT_OPTIONS, parseAnalysisInput, assertPlanReady, type AnalysisInput, type AnalysisRecord, type ProductKind } from '@/modules/incidence-analysis/model';
import {MINING_MODULE_NAME,defaultMiningSettings,defaultInstitutionalSettings} from '@/modules/incidence-analysis/configuration';
import type {AnalysisRun} from '@/modules/incidence-analysis/executionTypes';

const messages: Record<string, string> = {
  DOCUMENT_CLASSIFICATION_REQUIRED:'Selecciona la clasificación de acceso antes de generar el informe.',
  DOCUMENT_REQUEST_CONFLICT:'Cambió la emisión del informe. Vuelve a generar y confirma su clasificación.',
  DOCUMENT_IDENTITY_INVALID:'No se pudo verificar el folio y la clasificación del informe. Vuelve a generar.',
  MAP_BASE_UNAVAILABLE: 'No se pudo obtener el mapa de Google Maps. Tus datos y productos anteriores siguen guardados; vuelve a actualizar el informe.',
  ANALYSIS_STORAGE_NOT_READY: 'El servicio de análisis no está disponible por el momento. Tu captura se conserva.',
  REVISION_CONFLICT: 'Este registro cambió en otra ventana. Tu captura está conservada aquí; descarga el borrador antes de abrir de nuevo el registro.',
  PLAN_OUTDATED: 'El resumen ya no corresponde a la captura. Solicita una nueva versión.',
  OBJECTIVE_REQUIRED: 'Explica el objetivo del análisis.', CROSSING_REQUIRED: 'Explica cómo deben cruzarse las fuentes.',
  SOURCE_REQUIRED: 'Selecciona el acervo o agrega archivos.', ATTACHMENT_INCOMPLETE: 'Completa el tipo, contenido, propósito y carga de cada archivo.',
  PRODUCT_PURPOSE_REQUIRED: 'Explica qué debe mostrar cada mapa o gráfico seleccionado.',
  INVALID_DATE_RANGE: 'La fecha inicial debe ser anterior o igual a la final.', INVALID_DATE: 'Revisa las fechas capturadas.',
  FILE_SIZE_LIMIT: 'Esta carga admite originales de hasta 2 GB, transferidos por partes. El archivo preparado no se ha descartado.', FILE_TYPE_UNSUPPORTED: 'Revisa el nombre del archivo: debe tener un nombre válido sin rutas ni caracteres de control.',
  MEDIA_READING_PENDING: 'La grabación continúa preparándose por intervalos. Los avances quedan guardados.',
  MEDIA_FORMAT_UNREADABLE: 'Se conservó el original, pero no pudo abrirse la grabación. Puede estar dañada, cifrada o necesitar otro códec.',
  MEDIA_DURATION_UNVERIFIED: 'El original está guardado, pero su duración no pudo verificarse; no se declarará una lectura completa.',
  MEDIA_INTERVAL_UNREADABLE: 'No se pudo leer un intervalo de la grabación. Reintenta: los intervalos anteriores permanecen guardados.',
  DOCUMENT_READING_PENDING: 'El documento continúa preparándose por páginas o imágenes. Los avances quedan guardados.',
  DOCUMENT_PASSWORD_REQUIRED: 'El PDF está cifrado y necesita una copia autorizada que pueda abrirse. El original permanece guardado.',
  DOCUMENT_FORMAT_INVALID: 'El original está guardado, pero no se pudo leer su estructura. Requiere revisión o un conversor compatible.',
  FILE_STREAM_READER_REQUIRED: 'El original está guardado. Este formato grande requiere un lector por flujo antes de analizar su contenido.',
  BODY_TOO_LARGE: 'La captura o el archivo excede el tamaño admitido.',
  AI_MODEL_UNAVAILABLE: 'El modelo de IA no está disponible en el servicio configurado. Tu captura sigue guardada.',
  AI_ACCESS_DENIED: 'El proveedor de IA rechazó el acceso. Tu captura sigue guardada.',
  AI_CAPACITY_BUSY: 'El proveedor de IA está ocupado. Tu captura sigue guardada; puedes volver a preparar el resumen.',
  AI_TIMEOUT: 'La IA superó el tiempo de respuesta. Tu captura sigue guardada; puedes volver a preparar el resumen.',
  PANDILLAS_ACCESS_REQUIRED: 'Tu cuenta no tiene acceso vigente al catálogo de Pandillas. Revisa la sesión o desmarca esa fuente para continuar.',
  PANDILLAS_SOURCE_UNAVAILABLE: 'No se pudo consultar Pandillas. Tu captura está guardada; vuelve a preparar el resumen.',
  PANDILLAS_SOURCE_CAPACITY: 'El catálogo de Pandillas requiere una consulta más acotada. Tu captura está guardada.',
  ANALYSIS_UNAVAILABLE: 'El servidor no pudo preparar el resumen. Tu captura sigue guardada.',
  AI_NOT_CONFIGURED: 'El servicio de IA no está disponible por el momento.', AI_UNAVAILABLE: 'La IA no está disponible. Tu captura permanece guardada.',
  AI_PLAN_INCOMPLETE: 'La IA no terminó el resumen. Puedes volver a solicitarlo.',
  PROJECT_ACCESS_UNAUTHENTICATED: 'Inicia sesión para recuperar tus análisis.',
  CORPUS_SELECTION_REQUIRED: 'Selecciona fuentes del acervo y su ámbito estadístico.',
  CORPUS_NOT_ADMITTED: 'Las fuentes seleccionadas requieren revisar su procedencia, cobertura o vínculo institucional.',
  CORPUS_PERIOD_OUT_OF_SCOPE: 'El periodo histórico queda fuera de la cobertura institucional autorizada.',
  DATA_PERIOD_REQUIRED: 'Captura el inicio y fin del periodo de datos históricos.',
  EVENT_COLUMNS_REQUIRED: 'La tabla de eventos requiere columnas de fecha y tipo de incidente.',
  EVENT_TABLE_REQUIRED: 'Usa una tabla de eventos individuales; las encuestas, tasas y tablas agregadas deben incorporarse como contexto.',
  EVENT_ROW_INVALID: 'Hay fechas o tipos de incidente inválidos. Corrige el archivo antes de analizarlo.',
  EVENT_COORDINATES_INVALID: 'El archivo contiene coordenadas incompletas o fuera de rango.',
  EVENT_ID_CONFLICT: 'Un mismo identificador de evento aparece con datos contradictorios.',
  EVENT_HOUR_INVALID: 'Hay horas inválidas en la tabla.',
  COLUMN_MAPPING_AMBIGUOUS: 'Hay varias columnas candidatas para una misma variable. Homologa sus encabezados.',
  ATTACHMENT_COVERAGE_MISMATCH: 'Hay eventos fuera de la cobertura declarada del archivo.',
  SOURCE_ROW_LIMIT: 'La estructura de columnas requiere revisión; el original completo permanece guardado.',
  SOURCE_EXPANSION_LIMIT: 'El original se conserva, pero su expansión necesita un lector de mayor capacidad; no se declarará un resultado parcial como completo.',
  SOURCE_VALUE_LIMIT: 'El original está guardado. La estructura de esta hoja requiere un lector de mayor capacidad antes de completar su análisis.',
  XLSX_SHEET_LIMIT: 'El lector no pudo completar el inventario del libro; el original se conserva para revisión.',
  XLSX_SHEET_SELECTION_REQUIRED: 'Elige la hoja que deseas analizar en la lista del archivo.',
  XLSX_SHEET_NOT_FOUND: 'La hoja indicada no existe en el Excel. Revisa su nombre o deja vacío el campo para detección automática.',
  INVALID_TABLE: 'No se pudo leer la tabla. Revisa sus encabezados, separadores y estructura; no se modificó el original.',
  CONTEXT_DATE_REVIEW_REQUIRED: 'La tabla de contexto tiene una columna de fecha con valores no reconocibles. Usa fechas AAAA-MM-DD, DD/MM/AAAA o meses AAAA-MM en la columna mes.',
  FILE_INTEGRITY_FAILED: 'No se pudo comprobar el archivo guardado. Descárgalo y revísalo antes de reemplazarlo.',
  SINGLE_SHEET_REQUIRED: 'Carga un XLSX con una sola hoja para establecer sus columnas sin ambigüedad.',
  DOCUMENT_REVIEW_REQUIRED: 'El documento contiene páginas sin texto extraíble o no legibles. Requiere revisión antes de incorporarlo.',
  CONTEXT_LIMIT_REQUIRES_SELECTION: 'La lectura completa requiere continuar por lotes. Solicita de nuevo el resumen para reanudar los avances guardados.',
  AI_BATCH_INVALID: 'No se pudo validar la lectura del lote actual. Reintenta; los lotes completados siguen guardados.',
  AI_SPEC_INVALID: 'No se pudo preparar una propuesta completa. Solicita otra versión o precisa el objetivo.',
  AI_CITATION_INVALID: 'La cita propuesta no coincide con el documento; solicita otra versión del resumen.',
  AI_CITATION_REQUIRED: 'El resumen no incorporó todas las fuentes de contexto. Solicita una revisión.',
  EXECUTABLE_PLAN_REQUIRED: 'Solicita un nuevo resumen para preparar sus datos y operaciones ejecutables.',
  EXECUTION_BLOCKED: 'El resumen tiene impedimentos pendientes. Precisa la solicitud y solicita otra versión.',
  FORECAST_COVERAGE_REQUIRED: 'La predicción requiere cobertura declarada de meses completos para todo el histórico.',
  FORECAST_HISTORY_INSUFFICIENT: 'La predicción necesita al menos observaciones mensuales suficientes para evaluar el método elegido y un horizonte máximo de 12 meses.',
  MINING_HISTORY_REQUIRED: 'La minería temporal necesita meses observados suficientes para establecer una referencia comparativa.',
  MAP_COORDINATES_REQUIRED: 'El mapa solicitado no tiene registros georreferenciados para los filtros elegidos.',
  POINT_MAP_LIMIT: 'Para más de 10 000 puntos, solicita calor o cuadrícula, o reduce los filtros.',
  MAP_SCOPE_TOO_LARGE: 'Reduce el ámbito geográfico a un área local para generar este mapa.',
  RUN_BUSY: 'La generación continúa. El avance se consultará automáticamente; si se interrumpió, aparecerá la opción para retomarla.',
  VALIDATION_REQUIRED: 'Valida el resumen vigente antes de ejecutar.',
  SNAPSHOT_INTEGRITY_FAILED: 'La copia de datos no superó la verificación de integridad.',
};
type Listed = Pick<AnalysisRecord, 'id' | 'registration' | 'status' | 'updatedAt'> & { objective: string };
class AnalysisRequestError extends Error { constructor(message:string,public code?:string,public attachmentId?:string){super(message);} }
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if(init?.method==='POST'&&/\/api\/incidencia\/analyses\/[^/]+\/runs$/.test(url)){
    const id=url.split('/').at(-2)!,governance=await prepareGovernedDocument(id,'Min');
    init={...init,body:JSON.stringify({...JSON.parse(String(init.body)),documentRequestId:governance.requestId})};
  }
  return withAnalysisRequestTimeout(async signal=>{
  const response = await fetch(url, { ...init, signal, cache: 'no-store' });
  const data = await response.json().catch(()=>({error:response.status===401?'PROJECT_ACCESS_UNAUTHENTICATED':'ANALYSIS_UNAVAILABLE'}));
  if (!response.ok) {
    const details = ['ATTACHMENT_INCOMPLETE','CORPUS_PERIOD_OUT_OF_SCOPE'].includes(data.error) && Array.isArray(data.issues) ? data.issues.filter((issue: unknown) => typeof issue === 'string').join(' ') : '';
    
    throw new AnalysisRequestError((details || messages[data.error] || 'No se pudo completar la operación. Tu captura está guardada; vuelve a intentar.'),data.error,data.attachmentId);
  }
  return data;
  });
}
function friendlyAnnexName(name:string){const labels:Record<string,string>={variables_explotadas:'Variables analizadas',citas_documentales:'Referencias documentales',cruce_mes_tipo:'Comparación mensual',distribuciones:'Distribuciones',evaluacion_predictiva:'Evaluación de proyecciones',pronostico:'Proyección',datos_cuadricula:'Datos del mapa',concentracion_espacial:'Concentración espacial',anomalias_temporales:'Cambios temporales',cruce_nominal_pandillas:'Coincidencias con Pandillas',fuentes_y_calidad:'Fuentes y calidad',registros:'Registros',relaciones_temporales:'Relaciones temporales',convergencia_espacial:'Coincidencias espaciales',heatmap:'Mapa de calor',points:'Mapa de puntos',bars:'Gráfico de barras',trend:'Gráfico de tendencia',pie:'Gráfico circular',areas:'Mapa por cuadrícula'};const base=name.replace(/\.[^.]+$/,''),match=/^(.*?)(-\d+)?$/.exec(base)!;return (labels[match[1]]||match[1].replace(/_/g,' '))+(match[2]?' '+match[2].slice(1):'');}
const json = (body: unknown, method = 'POST'): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const workflowSteps: {number: WorkflowStep; label: string; help: string}[] = [
  {number: 1, label: 'Solicitud', help: 'Captura el objetivo y el periodo.'},
  {number: 2, label: 'Fuentes y anexos', help: 'Prepara los archivos, las fuentes y los anexos.'},
  {number: 3, label: 'Resumen', help: 'Prepara, revisa y valida el resumen.'},
  {number: 4, label: 'Informe y anexos', help: 'Genera el informe a partir del resumen validado.'},
  {number: 5, label: 'Impresión', help: 'Obtén el informe vigente para imprimirlo.'},
];
const fieldClass = 'w-full rounded border border-slate-600 bg-slate-900 p-3 text-sm';
function TextField({ label, value, onChange, multiline = true, id }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean;id?:string }) {
  return <label className="grid gap-2 text-sm">{label}{multiline
    ? <textarea id={id} maxLength={12000} className={fieldClass} rows={3} value={value} onChange={e => onChange(e.target.value)} />
    : <input id={id} maxLength={1000} className={fieldClass} value={value} onChange={e => onChange(e.target.value)} />}</label>;
}

export function IncidenceAnalysisWorkspace() {
  const { user,loading } = useAuth();
  if(loading)return <output aria-live="polite">Recuperando sesión…</output>;
  return user ? <Workspace key={String(user.id)} scope={String(user.id)} /> : <Action help="Inicia sesión para continuar con tu registro guardado. La copia local de la captura se conserva." onClick={()=>window.location.assign('/login')}>Iniciar sesión para continuar</Action>;
}

function Workspace({ scope }: {scope: string}) {
  const [record, setRecord] = useState<AnalysisRecord | null>(null), [input, setInput] = useState<AnalysisInput | null>(null);
  const [analyses, setAnalyses] = useState<Listed[]>([]), [picker, setPicker] = useState(false), [selectedId, setSelectedId] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [expandedProducts,setExpandedProducts]=useState<Record<string,boolean>>({});
  const [sessionExpired,setSessionExpired]=useState(false);
  const [pending,setPending]=useState(false),[reviewNotice,setReviewNotice]=useState<string[]|null>(null);
  const runRead=useRef(0);
  const planningGeneration=useRef(0);
  useEffect(()=>()=>{planningGeneration.current++;},[]);
  const [requestedStep,setStep]=useState<WorkflowStep>(1),[tools,setTools]=useState(false),[issues,setIssues]=useState<WorkflowIssue[]>([]);
  const [inspections,setInspections]=useState<Record<string,FileInspection>>({}),[fileErrors,setFileErrors]=useState<Record<string,string>>({}),[inspectingId,setInspectingId]=useState(''),[inspectionRetry,setInspectionRetry]=useState(0);
  const inspectionCache=useRef<Record<string,FileInspection>>({}),operationBusy=useRef(false);
  const inspectionRequests=useRef<Partial<Record<string,Promise<{sha256:string;inspection:FileInspection}>>>>({});
  const [preparationTick,setPreparationTick]=useState(0);
  const [catalogRequested,setCatalogRequested]=useState(false),[catalogError,setCatalogError]=useState('');
  const [search, setSearch] = useState('');
  const [corpusOptions,setCorpusOptions]=useState<CorpusOption[]>([]),[showSources,setShowSources]=useState(false),[runs,setRuns]=useState<AnalysisRun[]>([]);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [saved, setSaved] = useState('');
  const working=busy||!!record&&(!!inspectingId||runs.some(run=>run.status==='RUNNING'&&Date.parse(run.leaseUntil)>Date.now()));
  const interaction=useMiningInteractions(working);
  const current = useRef<AnalysisRecord | null>(null), draft = useRef<AnalysisInput | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve()), dirty = useRef(false);
  const blocked = useRef(false);
  const availableStep = input && record ? availableWorkflowStep(input, record, pending, runs, inspections) : 1;
  const step = Math.min(requestedStep, availableStep) as WorkflowStep;
  const localKey = (id: string) => `incidence-analysis-draft:${scope}:${id}`;
  const accept = (next: AnalysisRecord) => { current.current = next; setRecord(next); };
  function update(next: AnalysisInput) {
    draft.current = next; setInput(next); setIssues([]); dirty.current = true;setPending(true); setSaved('Guardado pendiente');
    if (current.current) {
      try { localStorage.setItem(localKey(current.current.id), JSON.stringify({ revision: current.current.revision, input: next })); }
      catch { setMessage('No se pudo guardar la copia local. Usa Guardar antes de salir.'); }
    }
  }
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const task = queue.current.catch(() => undefined).then(work);
    queue.current = task;
    return task;
  }
  async function save() {
    return serial(async () => {
      if (!current.current || !draft.current) throw new Error('Abre un análisis.');
      if (blocked.current) throw new Error(messages.REVISION_CONFLICT);
      if (!dirty.current) return current.current;
      const snapshot = draft.current;
      try {
        const { analysis } = await request<{analysis: AnalysisRecord}>(`/api/incidencia/analyses/${current.current.id}`, json({ revision: current.current.revision, input: snapshot }, 'PUT'));
        accept(analysis);
        if (draft.current === snapshot) {
          dirty.current = false;setPending(false); setSaved('Guardado');
          try { localStorage.removeItem(localKey(analysis.id)); } catch { /* Server save remains authoritative. */ }
        } else {
          try { localStorage.setItem(localKey(analysis.id), JSON.stringify({ revision: analysis.revision, input: draft.current })); } catch { /* Pending fields remain visible. */ }
        }
        return analysis;
      } catch (e) {
        if (e instanceof Error && e.message === messages.REVISION_CONFLICT) blocked.current = true;
        throw e;
      }
    });
  }
  function load(next: AnalysisRecord, recoverLocal = true) {
    accept(next); draft.current = next.input; setInput(next.input); dirty.current = false;setPending(false);setReviewNotice(null);runRead.current++; blocked.current = false; setMessage(''); setSaved('Guardado'); setSelectedPlanId('');setExpandedProducts({});setRuns([]);setShowSources(false);setCorpusOptions([]);setCatalogRequested(false);setCatalogError('');setIssues([]);setFileErrors({});setInspections({});setInspectingId('');setTools(false);setStep(availableWorkflowStep(next.input, next, false, []));
    try {
      const local = localStorage.getItem(localKey(next.id));
      if (local && recoverLocal) {
        const recovered = JSON.parse(local);
        if (recovered.revision === next.revision) {
          const checked = parseAnalysisInput(recovered.input);
          checked.attachments = checked.attachments.map(a => ({ ...a, file: next.input.attachments.find(x => x.id === a.id)?.file }));
          update(checked); setStep(availableWorkflowStep(checked, next, true, [])); setMessage('Captura pendiente recuperada de este navegador.');
        }
        else { setMessage('Existe una captura local de otra versión. Descarga el borrador local antes de continuar.'); blocked.current = true; }
      }
    } catch { setMessage('No se pudo recuperar la copia local.'); }
  }
  async function removeAnalysis(id:string){
    await serial(async()=>{
      const target=current.current?.id===id?current.current:(await request<{analysis:AnalysisRecord}>('/api/incidencia/analyses/'+id)).analysis;
      if(!window.confirm('¿Borrar el expediente '+target.registration+'? Se quitará de tus expedientes y dejarán de estar disponibles sus archivos e informes. La captura pendiente de este expediente también se descartará.'))return;
      await request('/api/incidencia/analyses/'+id,json({revision:target.revision},'DELETE'));
      try{localStorage.removeItem(localKey(id));}catch{/* The server deletion remains authoritative. */}
      setAnalyses(previous=>previous.filter(a=>a.id!==id));setSelectedId('');
      if(current.current?.id===id){
        ++runRead.current;current.current=null;draft.current=null;dirty.current=false;blocked.current=false;
        setRecord(null);setInput(null);setPending(false);setRuns([]);setInspections({});setFileErrors({});setSelectedPlanId('');setStep(1);setSaved('');setReviewNotice(null);
      }
      setMessage('Expediente '+target.registration+' eliminado.');
    });
  }
  async function perform(work: () => Promise<void>) {
    if(operationBusy.current)return;
    operationBusy.current=true;setBusy(true); setMessage('');
    try { await work(); } catch (e) {
      if(e instanceof AnalysisRequestError&&e.code==='PROJECT_ACCESS_UNAUTHENTICATED')setSessionExpired(true);
      const text=e instanceof Error?e.message:'No se pudo completar la operación.';
      if(e instanceof AnalysisRequestError&&e.attachmentId){
        const index=draft.current?.attachments.findIndex(a=>a.id===e.attachmentId)??-1;
        setFileErrors(previous=>({...previous,[e.attachmentId!]:text}));setStep(2);
        setMessage((index>=0?'Archivo '+(index+1)+': ':'')+text);
        requestAnimationFrame(()=>document.getElementById('incidence-attachment-'+e.attachmentId)?.scrollIntoView({behavior:'smooth',block:'center'}));
      }else{setMessage(text);if(e instanceof AnalysisRequestError&&e.code?.startsWith('CORPUS_'))setStep(2);}
    }
    finally { operationBusy.current=false;setBusy(false);setPreparationTick(value=>value+1); }
  }
  useEffect(() => {
    if (!input || !record?.id || !dirty.current || blocked.current || busy) return;
    const timer = setTimeout(() => { void save().catch(e => setMessage(e.message)); }, 700);
    return () => clearTimeout(timer);
    // save uses the current refs and serializes writes across autosave and manual actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, record?.id, busy]);
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirty.current || busy) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [busy]);

  async function upload(attachmentId: string, file: File) {
    if (!file.size || file.size > MINING_MAX_FILE_BYTES) throw new Error(messages.FILE_SIZE_LIMIT);
    const latest = await save();
    let analysis:AnalysisRecord|undefined;
    if(file.size<=3*1024*1024){const form=new FormData();form.set('file',file);form.set('revision',String(latest.revision));form.set('attachmentId',attachmentId);analysis=(await request<{analysis:AnalysisRecord}>('/api/incidencia/analyses/'+latest.id+'/files',{method:'POST',body:form})).analysis;}
    else{const sha=await miningBrowserFileHash(file,(read,total)=>setSaved('Verificando original '+Math.round(read/total*100)+' %')),size=2*1024*1024,count=Math.ceil(file.size/size);for(let index=0;index<count;index++){setSaved('Cargando archivo '+Math.round(index/count*100)+' %');const form=new FormData();form.set('file',file.slice(index*size,Math.min(file.size,(index+1)*size)),file.name+'.part');for(const [key,value]of Object.entries({revision:latest.revision,attachmentId,uploadSha256:sha,chunkIndex:index,chunkCount:count,totalSize:file.size,originalName:file.name,originalMime:file.type}))form.set(key,String(value));const result=await request<{analysis?:AnalysisRecord}>('/api/incidencia/analyses/'+latest.id+'/files',{method:'POST',body:form});if(result.analysis)analysis=result.analysis;}}
    if(!analysis)throw new AnalysisRequestError('La carga no se completó. Vuelve a seleccionar el mismo archivo para retomarla.','UPLOAD_INCOMPLETE',attachmentId);
    accept(analysis); draft.current = analysis.input; setInput(analysis.input); setSaved('Archivo guardado');
  }
  async function inspectCompleteFile(recordId:string,attachment:AnalysisAttachment){
    const key=recordId+':'+attachment.id+':'+attachment.file!.sha256;if(inspectionRequests.current[key])return inspectionRequests.current[key];
    const generation=planningGeneration.current;
    const task=(async()=>{const result=await request<{sha256:string;inspection:FileInspection}>('/api/incidencia/analyses/'+recordId+'/files?inspect=1&attachmentId='+encodeURIComponent(attachment.id));
      if(result.sha256!==attachment.file!.sha256)throw new AnalysisRequestError(messages.FILE_INTEGRITY_FAILED,'FILE_INTEGRITY_FAILED',attachment.id);
      if(result.inspection.processingKind)for(;;){
        if(generation!==planningGeneration.current||current.current?.id!==recordId||draft.current?.attachments.find(a=>a.id===attachment.id)?.file?.sha256!==attachment.file!.sha256)throw new AnalysisRequestError('Preparación detenida; puede reanudarse.','OPERATION_CANCELLED',attachment.id);
        const media=result.inspection.processingKind==='MEDIA';const reading=await request<{sha256:string;progress:{complete:boolean;completed:number;total:number;duration?:number;unsupported?:number}}>('/api/incidencia/analyses/'+recordId+'/'+(media?'media':'documents'),json({attachmentId:attachment.id,sha256:attachment.file!.sha256}));
        if(reading.sha256!==attachment.file!.sha256)throw new AnalysisRequestError(messages.FILE_INTEGRITY_FAILED,'FILE_INTEGRITY_FAILED',attachment.id);
        setSaved(media?'Leyendo grabación: '+reading.progress.completed+' de '+reading.progress.total+' intervalos; '+Math.ceil(reading.progress.duration||0)+' segundos de duración.':'Leyendo documento: '+reading.progress.completed+' de '+reading.progress.total+' lecturas de texto, página o imagen.');
        if(reading.progress.complete){result.inspection.description=media?'Grabación leída completa: '+Math.ceil(reading.progress.duration||0)+' segundos y '+reading.progress.total+' intervalos con transcripción o descripción. Se conserva el original y las marcas de tiempo.':reading.progress.unsupported?'Lectura finalizada con '+reading.progress.unsupported+' recursos que requieren conversor. Esas partes no se presentarán como analizadas; el original se conserva.':'Documento leído por sus páginas, texto y recursos visuales, con localizadores y original verificable.';if(reading.progress.unsupported)result.inspection.processingStatus='CONVERSION_REQUIRED';break;}
      }
      return result;
    })();inspectionRequests.current[key]=task;try{return await task;}finally{delete inspectionRequests.current[key];}
  }
  const inspectionBatchKey=record?.id+':'+(input?.attachments.filter(a=>a.file).map(a=>a.id+':'+a.file!.sha256).join('|')||'');
  useEffect(()=>{
    if(step!==2){setInspectingId('');return;}
    if(!record?.id||!input||blocked.current)return;
    let cancelled=false;const recordId=record.id,attachments=input.attachments.filter(a=>a.file);
    void (async()=>{
      for(const attachment of attachments){
        if(cancelled)break;
        const key=recordId+':'+attachment.id+':'+attachment.file!.sha256;
        try{
          let inspection=inspectionCache.current[key];
          if(!inspection){
            setInspectingId(attachment.id);
            const result=await inspectCompleteFile(recordId,attachment);
            if(result.sha256!==attachment.file!.sha256)throw new AnalysisRequestError(messages.REVISION_CONFLICT,'REVISION_CONFLICT',attachment.id);
            inspection=result.inspection;inspectionCache.current[key]=inspection;
          }
          if(cancelled||current.current?.id!==recordId||!draft.current)continue;
          const latest=draft.current.attachments.find(a=>a.id===attachment.id);
          if(!latest||latest.file?.sha256!==attachment.file!.sha256)continue;
          setInspections(previous=>({...previous,[attachment.id]:inspection}));
          setFileErrors(previous=>{const next={...previous};delete next[attachment.id];return next;});
          const next=prepareAttachmentDefaults(latest,inspection);
          if(mayPrepareAutomatically(current.current.status,blocked.current||operationBusy.current)&&JSON.stringify(next)!==JSON.stringify(latest))update({...draft.current,attachments:draft.current.attachments.map(a=>a.id===attachment.id?next:a)});
        }catch(error){
          if(!cancelled&&current.current?.id===recordId){
            if(error instanceof AnalysisRequestError&&error.code==='REVISION_CONFLICT'){blocked.current=true;setMessage(messages.REVISION_CONFLICT);}
            setFileErrors(previous=>({...previous,[attachment.id]:error instanceof Error?error.message:'No se pudo preparar el archivo.'}));
          }
        }
      }
      if(!cancelled)setInspectingId('');
    })();
    return()=>{cancelled=true;};
    // The batch key changes only with file identity, so typing does not restart inspection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[step,inspectionBatchKey,inspectionRetry,preparationTick]);
  useEffect(()=>{
    if(step!==2||!input?.usePlatformCorpus||!record?.id||catalogRequested)return;
    const recordId=record.id;setCatalogRequested(true);setCatalogError('');
    void request<{sources:CorpusOption[]}>('/api/incidencia/analyses/sources').then(result=>{
      if(current.current?.id!==recordId||!draft.current)return;
      setCorpusOptions(result.sources);setShowSources(true);
      const geographicReference=chooseCorpusScope(result.sources,draft.current.datasetIds||[],draft.current.geographicReference||'');
      if(mayPrepareAutomatically(current.current.status,blocked.current||operationBusy.current)&&geographicReference!==draft.current.geographicReference&&geographicReference)update({...draft.current,geographicReference});
    }).catch(error=>{if(current.current?.id===recordId)setCatalogError(error instanceof Error?error.message:'No se pudo cargar el acervo.');});
    // Reads current refs to preserve edits made while the catalog loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[step,record?.id,input?.usePlatformCorpus,catalogRequested]);
  function showIssues(problems:WorkflowIssue[]){
    setIssues(problems);setStep(problems[0].step);setMessage('Revisa los campos señalados.');
    const id=problems[0].attachmentId;if(id)requestAnimationFrame(()=>document.getElementById('incidence-attachment-'+id)?.scrollIntoView({behavior:'smooth',block:'center'}));
  }
  async function navigate(target:WorkflowStep){
    if(!draft.current)return;
    const problems=workflowIssues(draft.current,inspections).filter(issue=>issue.step<target);
    if(problems.length){showIssues(problems);return;}
    const latest = await save();
    if (target > availableWorkflowStep(latest.input, latest, dirty.current, runs, inspections)) return;
    setStep(target);setMessage('');
  }
  async function generateSummary(){
    if(!draft.current||!current.current)return;
    setSaved('Preparando los archivos del expediente…');
    const inspected={...inspections};
    for(const attachment of draft.current.attachments.filter(a=>a.file)){
      const key=current.current.id+':'+attachment.id+':'+attachment.file!.sha256;
      if(!inspectionCache.current[key]){
        const result=await inspectCompleteFile(current.current.id,attachment);
        if(result.sha256!==attachment.file!.sha256)throw new AnalysisRequestError(messages.FILE_INTEGRITY_FAILED,'FILE_INTEGRITY_FAILED',attachment.id);
        inspectionCache.current[key]=result.inspection;
      }
      inspected[attachment.id]=inspectionCache.current[key];
      const latest=draft.current.attachments.find(a=>a.id===attachment.id)!;
      const next=prepareAttachmentDefaults(latest,inspected[attachment.id]);
      if(JSON.stringify(next)!==JSON.stringify(latest))update({...draft.current,attachments:draft.current.attachments.map(a=>a.id===attachment.id?next:a)});
    }
    setInspections(inspected);
    const problems=workflowIssues(draft.current,inspected);
    if(problems.length){showIssues(problems);return;}
    const latest=await save();assertPlanReady(latest.input);setStep(3);
    setSaved('Preparando el resumen del expediente…');
    const generation=++planningGeneration.current;
    let previousProgress='',unchangedProgress=0;
    for(;;){
      if(generation!==planningGeneration.current||current.current?.id!==latest.id)return;
      const result=await request<{analysis?:AnalysisRecord;pending?:boolean;progress?:{completed:number;total:number}}>('/api/incidencia/analyses/'+latest.id+'/plan',json({revision:latest.revision,action:'generate',feedback:latest.input.reviewComment}));
      if(generation!==planningGeneration.current||current.current?.id!==latest.id)return;
      if(result.pending){
        const progress=JSON.stringify(result.progress);
        unchangedProgress=progress===previousProgress?unchangedProgress+1:0;previousProgress=progress;
        if(unchangedProgress>=5)throw new Error('La preparación no está avanzando. Puedes volver a preparar el resumen para reanudar las lecturas guardadas.');
        setSaved('Analizando el contenido completo por lotes: '+(result.progress?.completed??0)+' lecturas guardadas. Continuará automáticamente; puedes reanudar si cierras.');await new Promise(resolve=>setTimeout(resolve,500));continue;
      }
      if(!result.analysis)throw new Error('No se recibió el resumen del análisis.');
      accept(result.analysis);setSelectedPlanId('');setSaved('Resumen preparado; revísalo antes de aprobarlo');break;
    }
  }
  const missingRequirements = input ? workflowIssues(input, inspections).filter(issue => issue.step === step) : [];
  const selectedCorpus=corpusOptions.filter(source=>input?.datasetIds?.includes(source.id));
  const scopeChoices=selectedCorpus.length?selectedCorpus[0].geographicReferences.filter(reference=>selectedCorpus.every(source=>source.geographicReferences.includes(reference))):[];

  async function refreshPresentation(){const latest=await save();if(latest.status!=='VALIDATED'||latest.plans.at(-1)?.inputRevision!==latest.inputRevision)throw new Error('Valida el resumen vigente antes de actualizar el informe.');setSaved('Actualizando el informe y los mapas');++runRead.current;const result=await request<{runs:AnalysisRun[]}>('/api/incidencia/analyses/'+latest.id+'/runs',json({revision:latest.revision,refresh:true}));setRuns(result.runs);setSaved('Informe y mapas actualizados');}
  const latestPlan = record?.plans.at(-1);
  const printReport = printableReport(runs, latestPlan?.id);
  const primary=record?reviewAction(record,pending,selectedPlanId,runs):null;
  async function refreshRuns(){
    const id=current.current?.id;if(!id)return [];
    const token=++runRead.current,result=await request<{runs:AnalysisRun[]}>('/api/incidencia/analyses/'+id+'/runs');
    if(token===runRead.current&&current.current?.id===id)setRuns(result.runs);
    return result.runs;
  }
  async function downloadArtifact(runId:string,key:string,name:string){
    await downloadAnalysisFile('/api/incidencia/analyses/'+current.current!.id+'/runs/'+runId+'/artifacts/'+key,name);
  }
  async function continueReview(generateImmediately=false){
    if (!draft.current || !current.current) return;
    const problems = workflowIssues(draft.current, inspections);
    if (problems.length) { showIssues(problems); return; }
    const intent=reviewAction(current.current,dirty.current,selectedPlanId,runs);
    const latest=await save(),action=reviewAction(latest,false,selectedPlanId,runs);
    if((generateImmediately&&(action.kind==='VALIDATE'||action.kind==='GENERATE'))||action.kind==='RESOLVE'){
      ++runRead.current;
      const delivery=action.kind==='RESOLVE'?(await request<{analysis:AnalysisRecord}>('/api/incidencia/analyses/'+latest.id+'/plan',json({revision:latest.revision,action:'available-delivery',planId:latest.plans.at(-1)!.id}))).analysis:latest;
      if(delivery!==latest)accept(delivery);
      const result=await validateSummaryAndGenerate(delivery,{
        validate:async value=>(await request<{analysis:AnalysisRecord}>('/api/incidencia/analyses/'+value.id+'/plan',json({revision:value.revision,action:'validate',planId:value.plans.at(-1)!.id}))).analysis,
        validated:value=>{accept(value);setStep(4);setSelectedPlanId('');setSaved('Resumen validado. Generando informe y anexos…');},
        generate:value=>request<{runs:AnalysisRun[]}>('/api/incidencia/analyses/'+value.id+'/runs',json({revision:value.revision})),
      });
      ++runRead.current;setRuns(result.runs);setSaved('Informe y anexos guardados');return;
    }
    if(intent.kind==='PREPARE'||intent.kind==='UPDATE'){await generateSummary();return;}
    if(action.kind==='LATEST'){setSelectedPlanId('');return;}
    if(action.kind==='PREPARE'||action.kind==='UPDATE'){await generateSummary();return;}
    if(action.kind==='REFRESH'){await refreshRuns();return;}
    if(action.kind==='DOWNLOAD'){
      const run=runs.find(r=>r.planId===latest.plans.at(-1)!.id&&r.status==='COMPLETED')!,artifact=run.artifacts.find(a=>a.key==='institutional-word'||a.key==='institutional-pdf'||a.key==='final-product')!;
      await downloadArtifact(run.id,artifact.key,artifact.name);return;
    }
    const approved=latest;
    if(action.kind==='VALIDATE'){
      const validated=(await request<{analysis:AnalysisRecord}>('/api/incidencia/analyses/'+latest.id+'/plan',json({revision:latest.revision,action:'validate',planId:latest.plans.at(-1)!.id}))).analysis;
      accept(validated);setStep(4);setSelectedPlanId('');setSaved('Resumen validado. Puedes generar el informe y sus anexos.');return;
    }
    ++runRead.current;
    const result=await request<{runs:AnalysisRun[]}>('/api/incidencia/analyses/'+approved.id+'/runs',json({revision:approved.revision}));
    ++runRead.current;setRuns(result.runs);setSaved('Informe y anexos guardados');
  }
  async function sendCorrections(){
    if(selectedPlanId&&selectedPlanId!==current.current?.plans.at(-1)?.id){setSelectedPlanId('');setMessage('Se abrió el resumen vigente. Indica en él las correcciones que deseas enviar.');return;}
    const latest=await save(),plan=latest.plans.at(-1);
    if(!latest.input.reviewComment.trim()||(plan?.feedback===latest.input.reviewComment&&plan?.inputRevision===latest.inputRevision)){
      setMessage('Escribe qué deseas corregir en el resumen y pulsa Enviar correcciones.');document.getElementById('incidence-review-comment')?.focus();return;
    }
    await generateSummary();
  }
  useEffect(()=>{
    if(busy||step<3||!record?.id||!record.plans.length)return;
    let cancelled=false,timer:ReturnType<typeof setTimeout>|undefined;
    const poll=async()=>{try{const loaded=await refreshRuns();if(!cancelled&&loaded.some(run=>run.status==='RUNNING'&&Date.parse(run.leaseUntil)>Date.now()))timer=setTimeout(poll,3000);}catch(error){if(!cancelled){if(error instanceof AnalysisRequestError&&error.code==='PROJECT_ACCESS_UNAUTHENTICATED')setSessionExpired(true);setMessage(error instanceof Error?error.message:'No se pudieron recuperar los productos.');}}};
    void poll();
    // The read generation counter intentionally invalidates all outstanding requests at cleanup time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return()=>{cancelled=true;if(timer)clearTimeout(timer);++runRead.current;};
    // Reads the active record through refs; editing a comment must not restart product retrieval.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[step,busy,record?.id,record?.status,latestPlan?.id]);

  return <section ref={interaction.ref} onClickCapture={interaction.onClickCapture} data-feedback={interaction.waiting?"true":undefined} className="mining-workspace mx-auto grid w-full max-w-4xl gap-5" aria-label={MINING_MODULE_NAME}>
    <output className="mining-feedback" hidden={!interaction.waiting} role="status" aria-live="polite"><svg className="mining-clock" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><span>Un momento…</span></output>
    <div className="flex flex-wrap gap-3">
      {sessionExpired&&<Action help="Inicia sesión de nuevo para continuar. Tu captura pendiente sigue guardada en este navegador." onClick={()=>window.location.assign('/login')}>Iniciar sesión para continuar</Action>}
      <Action disabled={busy} help="Crea un proceso y asigna su número de registro." onClick={() => void perform(async () => {
        if (current.current) await save();
        load((await request<{analysis: AnalysisRecord}>('/api/incidencia/analyses', { method: 'POST' })).analysis); setPicker(false);
      })}>Nuevo análisis</Action>
      <Action disabled={busy} help="Recupera un proceso guardado para continuar su captura y revisión." onClick={() => void perform(async () => {
        if (current.current) await save();
        setAnalyses((await request<{analyses: Listed[]}>('/api/incidencia/analyses')).analyses); setSearch(''); setSelectedId(''); setPicker(true);
      })}>Abrir análisis</Action>
      {record && tools && <Action disabled={busy} help="Guarda toda la captura en el servidor." onClick={() => void perform(async () => { await save(); })}>Guardar</Action>}
      {record && <Action disabled={busy} help="Guarda el proceso y cierra su captura para retomarlo después." onClick={() => void perform(async () => {
        await save(); current.current = null; draft.current = null; setRecord(null); setInput(null);
      })}>Guardar y salir</Action>}
      {record && tools && <Action disabled={busy} help="Descarga la captura, sus resúmenes y los respaldos de conflictos. Los originales se descargan por separado." onClick={() => {
        const local = localStorage.getItem(localKey(record.id));
        const conflicts: unknown[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key?.startsWith(`${localKey(record.id)}:conflict:`)) {
            const value = localStorage.getItem(key); if (value) conflicts.push(JSON.parse(value));
          }
        }
        const blob = new Blob([JSON.stringify({ ...record, input: draft.current, pendingLocalDraft: local ? JSON.parse(local) : null, conflictBackups: conflicts }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = `${record.registration}-borrador.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Descargar borrador</Action>}
      {record&&<Action disabled={busy} aria-expanded={tools} help="Abre el guardado manual y la descarga del borrador. La captura también se guarda automáticamente." onClick={()=>setTools(!tools)}>{tools?'Cerrar opciones':'Más opciones'}</Action>}
      {record && blocked.current && <Action disabled={busy} help="Conserva tu captura en un respaldo local separado y abre la versión actual del servidor para resolver el conflicto." onClick={() => void perform(async () => {
        const pending = localStorage.getItem(localKey(record.id)) || JSON.stringify({ revision: record.revision, input: draft.current });
        localStorage.setItem(`${localKey(record.id)}:conflict:${Date.now()}`, pending);
        const latest = (await request<{analysis: AnalysisRecord}>(`/api/incidencia/analyses/${record.id}`)).analysis;
        localStorage.removeItem(localKey(record.id)); load(latest, false);
        setMessage('Se abrió la versión del servidor; la captura anterior se conservó como respaldo local.');
      })}>Recuperar versión del servidor</Action>}
    </div>
    {record&&<Action id="incidence-delete-analysis" disabled={working} help="Quita este expediente de tus registros y cierra el acceso a sus archivos e informes, después de confirmar su folio." onClick={()=>void perform(()=>removeAnalysis(record.id))}>Borrar expediente</Action>}
    {busy&&!record&&<output aria-live="polite">Recuperando análisis…</output>}
    {message && <p role="alert" className="text-sm text-amber-300">{message}</p>}
    {picker && <div className="flex flex-wrap items-end gap-3">
      <label className="grid w-full gap-2 text-sm">Buscar por registro u objetivo<input maxLength={200} className={fieldClass} value={search} onChange={e => setSearch(e.target.value)} /></label>
      <Action disabled={busy} help="Busca entre todos tus procesos por número de registro u objetivo." onClick={() => void perform(async () => {
        setAnalyses((await request<{analyses: Listed[]}>(`/api/incidencia/analyses?search=${encodeURIComponent(search)}`)).analyses); setSelectedId('');
      })}>Buscar</Action>
      <label className="grid flex-1 gap-2 text-sm">Análisis guardados<select className={fieldClass} value={selectedId} onChange={e => setSelectedId(e.target.value)}>
        <option value="">Seleccionar registro</option>{analyses.map(a => <option key={a.id} value={a.id}>{a.registration} — {a.objective?.slice(0, 90) || 'Sin objetivo'}</option>)}
      </select></label>
      <Action disabled={!selectedId || busy} help="Abre el registro seleccionado." onClick={() => void perform(async () => {
        if (current.current) await save();
        load((await request<{analysis: AnalysisRecord}>(`/api/incidencia/analyses/${selectedId}`)).analysis); setPicker(false);
      })}>Continuar</Action>
      <Action id="incidence-delete-selected-analysis" disabled={!selectedId||working} help="Borra el expediente seleccionado después de confirmar su folio." onClick={()=>void perform(()=>removeAnalysis(selectedId))}>Borrar expediente seleccionado</Action>
      <Action help="Cierra la selección de registros." onClick={() => setPicker(false)}>Cerrar</Action>
    </div>}
    {record && input && <>
      <label className="grid gap-2 text-sm">Número de registro<input className={fieldClass} readOnly value={record.registration} /></label>
      <output aria-live="polite" className="text-xs text-slate-400">{busy ? saved||'Procesando…' : saved}</output>
      <div className="flex flex-wrap gap-3">
        {workflowSteps.slice(0, availableStep).map(({number, label, help}) => (
          <Action key={number} disabled={busy} aria-current={step===number?'step':undefined}
            help={help} onClick={()=>void perform(()=>navigate(number))}>{label}</Action>
        ))}
      </div>
      <fieldset disabled={busy} className="grid gap-5 disabled:opacity-60">
        {missingRequirements.length>0&&<details className="text-sm">
          <summary>Requisitos pendientes para avanzar</summary>
          <ul className="ml-5 list-disc">
            {missingRequirements.map((issue,index)=><li key={index}>{issue.text}</li>)}
          </ul>
        </details>}
        {step===1&&<>
        <TextField label="Objetivo del análisis" value={input.objective} onChange={objective => update({ ...input, objective })} />
        <TextField label="Territorio" multiline={false} value={input.territory} onChange={territory => update({ ...input, territory })} />
        <div className="grid grid-cols-2 gap-4">{(['from', 'to'] as const).map(key => <label key={key} className="grid gap-2 text-sm">{key === 'from' ? 'Inicio del periodo de datos' : 'Fin del periodo de datos'}
          <input type="date" className={fieldClass} value={input[key]} onChange={e => update({ ...input, [key]: e.target.value })} /></label>)}</div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={input.analysisSettings?.forecast!==false} onChange={e=>update({...input,analysisSettings:{...defaultMiningSettings(),...input.analysisSettings,forecast:e.target.checked}})}/>Incluir proyecciones y escenarios</label>
        {tools&&<><label className="grid gap-2 text-sm">Tamaño de celda para mapas<select className={fieldClass} value={input.analysisSettings?.cellMeters||1000} onChange={e=>update({...input,analysisSettings:{...defaultMiningSettings(),...input.analysisSettings,cellMeters:Number(e.target.value) as 250|500|1000|2000}})}>{[250,500,1000,2000].map(n=><option key={n} value={n}>{n} metros</option>)}</select></label><label className="grid gap-2 text-sm">Meses de proyección<input className={fieldClass} type="number" min={1} max={12} value={input.analysisSettings?.horizonMonths||3} onChange={e=>update({...input,analysisSettings:{...defaultMiningSettings(),...input.analysisSettings,horizonMonths:Number(e.target.value)}})}/></label>{(['institution','area','author','reviewer','classification','title'] as const).map(key=><TextField key={key} multiline={false} label={({institution:'Institución',area:'Área responsable',author:'Elaboración',reviewer:'Revisión',classification:'Clasificación de acceso',title:'Título del informe'})[key]} value={{...defaultInstitutionalSettings(),...input.institutionalSettings}[key]} onChange={value=>update({...input,institutionalSettings:{...defaultInstitutionalSettings(),...input.institutionalSettings,[key]:value}})}/>)}</>}
        {issues.filter(issue=>issue.step===1).map((issue,index)=><p key={index} role="alert" className="text-sm text-amber-300">{issue.text}</p>)}
        {availableStep>=2&&<Action help="Guarda la solicitud y continúa con sus fuentes." onClick={()=>void perform(()=>navigate(2))}>Continuar con las fuentes</Action>}
        </>}
        {step===2&&<>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={input.usePlatformCorpus} onChange={e => update({ ...input, usePlatformCorpus: e.target.checked })} />Usar acervo estadístico de la plataforma</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!input.usePandillas} onChange={e => update({ ...input, usePandillas: e.target.checked })} />Usar información del módulo Pandillas</label>
        {input.usePlatformCorpus&&<>
          {!showSources&&!catalogError&&<output aria-live="polite">Preparando acervo…</output>}
          {catalogError&&<div className="grid gap-2"><p role="alert" className="text-sm text-amber-300">{catalogError}</p><Action help="Vuelve a consultar el catálogo de fuentes." onClick={()=>setCatalogRequested(false)}>Reintentar acervo</Action></div>}
          {showSources&&<CorpusSourcePicker sources={corpusOptions} selectedIds={input.datasetIds||[]} onChange={datasetIds=>{
            if(datasetIds.length>MAX_CORPUS_SOURCES){setMessage('Puedes seleccionar hasta '+MAX_CORPUS_SOURCES+' archivos del acervo por análisis.');return;}
            update({...input,datasetIds,geographicReference:chooseCorpusScope(corpusOptions,datasetIds,input.geographicReference||'')});
          }}/>}
          {(input.datasetIds?.length||0)>0&&(scopeChoices.length>1||!input.geographicReference)&&<label className="grid gap-2 text-sm">Ámbito estadístico<select className={fieldClass} value={input.geographicReference||''} onChange={event=>update({...input,geographicReference:event.target.value})}>
            <option value="">Seleccionar ámbito</option>{scopeChoices.map(reference=><option key={reference} value={reference}>{corpusScopeLabel(reference)}</option>)}
          </select></label>}
        </>}
        {issues.filter(issue=>issue.field==='corpus'||issue.field==='sources').map((issue,index)=><p key={index} role="alert" className="text-sm text-amber-300">{issue.text}</p>)}
        {input.attachments.some(a=>!a.purpose.trim())&&input.objective.trim()&&<Action help="Completa únicamente las indicaciones vacías de los archivos con el objetivo que ya capturaste. Puedes precisar cada una después." onClick={()=>update({...input,attachments:input.attachments.map(a=>a.purpose.trim()?a:{...a,purpose:input.objective})})}>Usar objetivo en archivos sin indicaciones</Action>}
        {input.attachments.map((a,index)=><div key={a.id}>
          <AnalysisAttachmentCard attachment={a} index={index} inspection={inspections[a.id]} inspecting={inspectingId===a.id} error={fileErrors[a.id]} issues={issues.filter(issue=>issue.attachmentId===a.id).map(issue=>issue.text)}
            onChange={attachment=>update({...input,attachments:input.attachments.map(item=>item.id===a.id?attachment:item)})}
            onPick={()=>document.getElementById('incidence-file-'+a.id)?.click()}
            onRemove={()=>update({...input,attachments:input.attachments.filter(item=>item.id!==a.id)})}
            onRetry={()=>{delete inspectionCache.current[record.id+':'+a.id+':'+a.file?.sha256];setInspectionRetry(value=>value+1);}}
            onDownload={()=>void perform(async()=>{
              const url='/api/incidencia/analyses/'+record.id+'/files?attachmentId='+encodeURIComponent(a.id);if(a.file!.size>24*1024*1024){const anchor=document.createElement('a');anchor.href=url+'&direct=1';anchor.download=a.file!.name;anchor.click();}else await downloadAnalysisFile(url,a.file!.name);
            })}/>
          <input id={'incidence-file-'+a.id} aria-label={'Seleccionar archivo '+(index+1)} type="file" className="sr-only" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void perform(()=>upload(a.id,file));}}/>
        </div>)}
        <Action help="Agrega un original y explica para qué se analizará. La carga admite cualquier extensión; el lector informa su compatibilidad y conserva el archivo. Los originales grandes se transfieren por partes, hasta 2 GB por archivo." onClick={() => update({ ...input, attachments: [...input.attachments, { id: crypto.randomUUID(), type: '', description: '', purpose: '' }] })}>Agregar archivo</Action>
        <fieldset className="grid gap-4"><legend className="mb-3 text-sm">Mapas y gráficos</legend>
          <Action help="Propone barras y tendencia con propósitos editables relacionados con el objetivo. Conserva los anexos y textos que ya capturaste." onClick={()=>update({...input,products:[...input.products.map(product=>product.purpose.trim()?product:{...product,purpose:suggestedProductPurpose(product.kind,input.objective)}),...(['bars','trend'] as ProductKind[]).filter(kind=>!input.products.some(product=>product.kind===kind)).map(kind=>({kind,purpose:suggestedProductPurpose(kind,input.objective)}))]})}>Sugerir gráficos</Action>
          {(Object.entries(PRODUCT_OPTIONS) as [ProductKind, string][]).map(([kind, label]) => {
            const product = input.products.find(p => p.kind === kind);
            return <div key={kind} className="grid gap-3"><label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!product} onChange={e => update({ ...input, products: e.target.checked ? [...input.products, { kind, purpose: suggestedProductPurpose(kind,input.objective) }] : input.products.filter(p => p.kind !== kind) })} />{label}</label>
              {product && <TextField label={`Qué debe indicar: ${label}`} value={product.purpose} onChange={purpose => update({ ...input, products: input.products.map(p => p.kind === kind ? { ...p, purpose } : p) })} />}</div>;
          })}
        </fieldset>
        {issues.filter(issue=>issue.field==='products').map((issue,index)=><p key={index} role="alert" className="text-sm text-amber-300">{issue.text}</p>)}
        {!input.crossingInstructions.trim()&&<Action help="Propone una comparación mensual por tipo de incidente, preservando cada fuente y evitando sumar posibles duplicados. Puedes editarla." onClick={()=>update({...input,crossingInstructions:suggestedCrossing})}>Proponer cruce</Action>}
        <TextField label="¿Cómo deben relacionarse las fuentes?" value={input.crossingInstructions} onChange={crossingInstructions => update({ ...input, crossingInstructions })} />
        {issues.filter(issue=>issue.field==='crossing').map((issue,index)=><p key={index} role="alert" className="text-sm text-amber-300">{issue.text}</p>)}
        <div className="flex flex-wrap gap-3"><Action help="Guarda las fuentes y vuelve a la solicitud." onClick={()=>void perform(()=>navigate(1))}>Volver a solicitud</Action>{availableStep>=3&&<Action help="Guarda la captura y prepara el resumen para revisión." onClick={()=>void perform(generateSummary)}>Preparar resumen</Action>}</div>
        </>}
        {step===3&&<>
        {record.plans.length > 0 && <>
          {tools&&<label className="grid gap-2 text-sm">Versiones del resumen<select className={fieldClass} value={selectedPlanId || latestPlan?.id} onChange={e => setSelectedPlanId(e.target.value)}>
            {record.plans.map(p => <option key={p.id} value={p.id}>Versión {p.version}{p.validatedAt ? ' — Validada' : ''}</option>)}
          </select></label>}
          <label className="grid gap-2 text-sm">Resumen de actuación<textarea readOnly className={fieldClass} rows={18} value={actuationSummary((record.plans.find(p => p.id === selectedPlanId) || latestPlan)?.text || '',(record.plans.find(p => p.id === selectedPlanId) || latestPlan)?.execution?.blockers)} /></label>
          <TextField id="incidence-review-comment" label="Correcciones al resumen" value={input.reviewComment===latestPlan?.feedback?'':input.reviewComment} onChange={reviewComment => update({ ...input, reviewComment })} />
          <p className="text-sm">Si no hay correcciones, deja el campo vacío y valida el resumen. Si las hay, envíalas y revisa la versión actualizada antes de validarla.</p>
        </>}
        <div className="flex flex-wrap gap-3">
          {primary?.kind!=='VALIDATE'&&primary?.kind!=='GENERATE'&&<Action id="incidence-primary-action" help="Si cambiaste la captura o escribiste correcciones, primero prepara y revisa el resumen actualizado." onClick={()=>void perform(()=>continueReview())}>{primary?.label}</Action>}
          {latestPlan&&<><p className="text-sm">El informe se genera con los resultados disponibles. Los mapas y gráficos inviables se omiten de los anexos y se explica el motivo en el informe.</p><Action id="incidence-validate-generate" disabled={working} help="Valida el resumen vigente y genera el informe con los anexos viables. Los anexos sin datos suficientes se omiten y sus limitaciones se documentan. También funciona después de aplicar correcciones; los cambios aún no incorporados se preparan primero para revisión." onClick={()=>void perform(()=>continueReview(true))}>Validar resumen y generar informe</Action></>}
          {latestPlan&&<Action id="incidence-send-corrections" help="Envía tus correcciones a la IA para que prepare otra propuesta de entrega. La nueva versión deberá validarse antes de generar el informe." onClick={()=>void perform(sendCorrections)}>Enviar correcciones</Action>}
          <Action help="Vuelve a los archivos y anexos para corregir o completar la solicitud." onClick={()=>void perform(()=>navigate(2))}>Ajustar fuentes</Action>
          {tools&&<><Action help="Prepara una versión nueva a partir de los comentarios, sin aprobarla automáticamente." onClick={()=>void perform(generateSummary)}>Preparar otra versión</Action><Action help="Vuelve a consultar los productos guardados del registro." onClick={()=>void perform(async()=>{await refreshRuns();})}>Consultar productos</Action></>}
        </div>
        </>}
      </fieldset>
      {step===4&&<div className="grid gap-4"><Action id="incidence-generate-products" disabled={busy} help="Ejecuta únicamente la versión que validaste y guarda el informe Word, PDF y los anexos. Si cambió la captura, primero debes revisar un resumen actualizado." onClick={()=>void perform(()=>continueReview())}>{primary?.label||'Generar informe y anexos'}</Action><Action disabled={busy} help="Regresa al resumen para consultarlo o enviar correcciones. Una nueva versión requiere validación." onClick={()=>setStep(3)}>Volver al resumen</Action></div>}
      {step===5&&printReport&&<div className="grid gap-3">
        <p className="text-sm">Descarga el informe vigente, ábrelo y selecciona Imprimir en tu visor.</p>
        <Action disabled={busy} help="Descarga el documento guardado de la versión validada."
          onClick={()=>void perform(()=>downloadArtifact(printReport.runId,printReport.artifact.key,printReport.artifact.name))}>Descargar informe para imprimir</Action>
      </div>}
      {step===3&&reviewNotice&&<AnalysisReviewNotice items={reviewNotice} onClose={()=>setReviewNotice(null)} onComment={()=>{setReviewNotice(null);requestAnimationFrame(()=>document.getElementById('incidence-review-comment')?.focus());}} onSources={()=>{setReviewNotice(null);void perform(()=>navigate(2));}}/>}
      {step===4&&runs.filter(run=>tools||(!pending&&record.status==='VALIDATED'&&run.planId===latestPlan?.id)).map(run=><fieldset key={run.id} className="grid gap-3 rounded border border-slate-700 p-4"><legend className="text-sm">Documentos del análisis{tools?' · versión '+run.planVersion:''}</legend>
        {run.status!=='COMPLETED'&&<input className={fieldClass} readOnly aria-label="Estado de la ejecución" value={run.status==='RUNNING'?'En curso; recuperable tras interrupción':`Pendiente de reintento: ${messages[run.error||'']||'No se pudo terminar. Puedes reintentar.'}`}/>}
        <div className="mining-products flex flex-wrap gap-3">
        {run.status==='COMPLETED'&&run.planId===latestPlan?.id&&<Action disabled={busy||pending} help="Actualiza la presentación del informe y los mapas con el resumen ya validado. Conserva los productos anteriores." onClick={()=>void perform(refreshPresentation)}>Actualizar informe y mapas</Action>}{run.artifacts.filter(a=>expandedProducts[run.id]||['institutional-word','institutional-pdf','final-product'].includes(a.key)).sort((a,b)=>{const rank=(key:string)=>key==='institutional-pdf'?0:key==='institutional-word'?1:2;return rank(a.key)-rank(b.key);}).map(a=><Action key={a.key} disabled={busy} help="Descarga el producto almacenado y verificado de esta ejecución." onClick={()=>void perform(async()=>{
          await downloadAnalysisFile('/api/incidencia/analyses/'+record.id+'/runs/'+run.id+'/artifacts/'+a.key,a.name);
        })}>{a.key==='institutional-word'?'Descargar Word':a.key==='institutional-pdf'?'Descargar PDF':a.key==='final-product'?'Descargar informe histórico':friendlyAnnexName(a.name.replace(`${record.registration}-v${run.planVersion}-`,''))}</Action>)}
        {run.artifacts.some(a=>!['institutional-word','institutional-pdf','final-product'].includes(a.key))&&<Action disabled={busy} aria-expanded={!!expandedProducts[run.id]} help="Muestra u oculta las tablas, mapas y gráficos guardados. Los documentos principales permanecen disponibles." onClick={()=>setExpandedProducts(previous=>({...previous,[run.id]:!previous[run.id]}))}>{expandedProducts[run.id]?'Ocultar anexos':'Ver anexos'}</Action>}
        </div>
      </fieldset>)}
    </>}
  </section>;
}
