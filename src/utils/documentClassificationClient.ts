'use client';
import {focusValidationTarget} from '@/components/FieldValidation';
import {ACCESS_CLASSIFICATIONS,accessClassification,type AccessClassification} from './documentGovernance';
import {assertClassificationReview,classificationReason,type ClassificationReviewModule,type DocumentClassificationReview} from './documentClassificationReview';
export function clientReportScope(){
 let actor:unknown=null;try{const id=JSON.parse(localStorage.getItem('perfilador.currentUser')||'null')?.id;actor=id===undefined||id===null?null:String(id);}catch{/* This is only a cancellation guard, never authorization. */}
 return JSON.stringify([window.location.pathname,actor]);
}
export type ReviewedClassificationChoice={classification:AccessClassification;decisionId:string;review:DocumentClassificationReview};
function markProductPreparationFields(fields:unknown){
 for(const prior of document.querySelectorAll<HTMLElement>('[data-automatic-product-invalid]')){prior.style.outline=prior.dataset.automaticProductOutline??'';prior.removeAttribute('data-automatic-product-invalid');delete prior.dataset.automaticProductOutline;}
 document.querySelectorAll('[data-automatic-product-error]').forEach(n=>n.remove());
 if(!Array.isArray(fields))return;
 for(const item of fields){if(typeof item?.field!=='string'||!/^[a-z0-9_-]{1,100}$/.test(item.field)||typeof item.message!=='string')continue;const target=document.getElementById(item.field);if(!target)continue;if(!target.hasAttribute('data-automatic-product-invalid'))target.dataset.automaticProductOutline=target.style.outline;target.dataset.automaticProductInvalid='true';target.style.outline='2px solid #ef4444';const note=document.createElement('p');note.dataset.automaticProductError='true';note.setAttribute('role','alert');note.style.cssText='color:#ef4444;font-weight:600;padding:.5rem';note.textContent=item.message;target.append(note);}
}
export function chooseAiDocumentClassification(projectId:string,module:ClassificationReviewModule):Promise<ReviewedClassificationChoice>{
 const route=/^\/project\/([^/]+)(?:\/|$)/.exec(window.location.pathname);if(route&&decodeURIComponent(route[1])!==projectId)return Promise.reject(Error('El expediente abierto cambió. Vuelve a solicitar el informe.'));
 return new Promise((resolve,reject)=>{
  const scope=clientReportScope(),controller=new AbortController(),dialog=document.createElement('dialog');let settled=false,proposal:any=null,preparationFailure:(Error&{targetId?:string})|null=null,busy=false,poll:ReturnType<typeof setTimeout>|undefined;
  dialog.setAttribute('aria-labelledby','ai-classification-title');dialog.style.cssText='box-sizing:border-box;overflow-wrap:anywhere;max-width:42rem;width:calc(100% - 2rem);max-height:90vh;overflow:auto;padding:1.5rem;border:1px solid #889daf;border-radius:12px;background:white;color:#142e48';
  const element=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
  const title=element('h2','Revisar clasificación del informe');title.id='ai-classification-title';title.style.cssText='font-size:1.3rem;font-weight:700;margin-bottom:1rem';
  const description=element('p','La IA revisa el informe y su anexo en una revisión acotada, con un máximo de dos intentos técnicos. La decisión final requiere tu validación. Esta revisión no ejecuta barridos ni búsquedas externas.');description.style.marginBottom='1rem';
  const status=element('p','Preparando la revisión de IA…');status.setAttribute('role','status');status.style.cssText='padding:.8rem;background:#edf5fa;margin-bottom:1rem';
  const suggestion=element('section'),proposedLabel=element('strong'),proposedReason=element('p'),coverage=element('p'),limits=element('div');suggestion.hidden=true;proposedReason.style.cssText='white-space:pre-wrap;margin:.7rem 0';coverage.style.fontSize='.85rem';suggestion.append(proposedLabel,proposedReason,coverage,limits);
  const label=element('label','Clasificación final'),select=element('select');select.setAttribute('aria-label','Clasificación final');select.style.cssText='box-sizing:border-box;display:block;width:100%;padding:.7rem;margin:.4rem 0 1rem;background:white;border:1px solid #8798a5;border-radius:5px';
  for(const value of ACCESS_CLASSIFICATIONS){const option=element('option',value);option.value=value;select.append(option);}label.append(select);label.hidden=true;
  const changeLabel=element('label'),change=element('input');change.type='checkbox';changeLabel.append(change,document.createTextNode(' Reclasificar o cambiar la explicación'));changeLabel.style.display='none';
  const reasonLabel=element('label','Explica por qué reclasificas el informe'),reason=element('textarea');reason.setAttribute('aria-label','Motivo de la reclasificación');reason.maxLength=600;reason.rows=4;reason.style.cssText='box-sizing:border-box;display:block;width:100%;padding:.7rem;margin:.5rem 0;border:1px solid #8798a5;border-radius:5px';reasonLabel.append(reason);reasonLabel.hidden=true;
  const help=element('p','La explicación validada se imprimirá en la carátula.');help.style.cssText='font-size:.85rem;margin:1rem 0';
  const error=element('p');error.setAttribute('role','alert');error.style.cssText='color:#a11919;white-space:pre-wrap;margin:.7rem 0';
  const review=element('button','Revisar apartado señalado');review.hidden=true;
  const buttons=element('div'),cancel=element('button','Cancelar'),retry=element('button','Reintentar revisión de IA'),confirm=element('button','Validar clasificación y continuar');buttons.style.cssText='display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.7rem;margin-top:1rem';
  for(const button of [cancel,review,retry,confirm]){button.type='button';button.style.cssText='padding:.7rem 1rem;border:1px solid #8798a5;border-radius:5px';}confirm.style.cssText+=';background:#142e48;color:white';confirm.disabled=true;retry.hidden=true;buttons.append(cancel,review,retry,confirm);
  dialog.append(title,description,status,suggestion,label,changeLabel,reasonLabel,help,error,buttons);
  const cleanup=()=>{controller.abort();clearInterval(guard);clearTimeout(poll);dialog.close();dialog.remove();};
  const stop=(message:string|Error)=>{if(settled)return;settled=true;cleanup();reject(message instanceof Error?message:Error(message));};
  const guard=setInterval(()=>{if(clientReportScope()!==scope)stop('Cambió la sesión o el expediente. Se canceló la preparación del informe.');},250);
  const current=()=>!settled&&clientReportScope()===scope;
  const reclassifying=()=>Boolean(proposal&&(change.checked||select.value!==proposal.classification));
  const update=()=>{const editable=Boolean(proposal?.status==='COMPLETED')&&!busy;select.disabled=!editable;change.disabled=!editable;const override=reclassifying();reasonLabel.hidden=!override;reason.disabled=!editable;reason.required=override;confirm.disabled=!editable||(override&&(reason.value.trim().length<10||reason.value.trim().length>600));};
  const request=async(body:unknown)=>{const response=await fetch('/api/institutional/document-classification',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(310000)]),body:JSON.stringify(body)});const result=await response.json();if(!current())throw Error('CLASSIFICATION_CLIENT_SCOPE_CHANGED');markProductPreparationFields(result.fields);if(!response.ok)throw Object.assign(Error(result.error||'No se pudo completar la revisión de IA.'),{code:typeof result.code==='string'?result.code:undefined,phase:result.phase==='PREPARATION'?'PREPARATION':undefined,targetId:typeof result.targetId==='string'&&/^[a-z0-9_-]{1,100}$/.test(result.targetId)?result.targetId:undefined,correlationId:result.correlationId});return result;};
  const prepare=async(isRetry=false,polls=0)=>{
   if(!current()||busy)return;busy=true;proposal=null;preparationFailure=null;review.hidden=true;retry.textContent='Reintentar revisión de IA';suggestion.hidden=true;label.hidden=true;changeLabel.style.display='none';reasonLabel.hidden=true;retry.hidden=true;error.textContent='';status.textContent='Revisando el informe con IA…';update();
   try{
    if(module==='Per'){
     status.textContent='Depurando y cruzando los módulos completos con el objetivo del estudio…';
     const response=await fetch('/api/expedientes/'+encodeURIComponent(projectId)+'/automatic-product',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(170000)])}),value=await response.json();if(!current())return;markProductPreparationFields(value.fields);
     if(!response.ok)throw Object.assign(Error(value.message||value.error||'No se completó el análisis automático.'),{code:value.error,phase:'PREPARATION',targetId:value.targetId??'institutional-report-downloads'});
     status.textContent='Análisis integrado listo. Preparando el diseño y la clasificación de acceso…';
    }
    const result=await request({action:'PROPOSE',projectId,module,retry:isRetry});if(!current())return;proposal=result.proposal;
    if(proposal?.projectId!==projectId||proposal.module!==module)throw Error('La propuesta no corresponde a este informe.');
    if(proposal.status==='PROCESSING'){status.textContent='La revisión está en curso. Esperando su resultado…';if(polls>=24)throw Error('La revisión sigue en proceso. Puedes volver a consultar su resultado.');poll=setTimeout(()=>void prepare(false,polls+1),5000);return;}
    if(proposal.status!=='COMPLETED')throw Error('El último intento de IA no se completó. Puedes reintentar la revisión.');
    const localActor=JSON.parse(scope)[1];if(localActor!==null&&proposal.actorId!==localActor)throw Error('Cambió la sesión. Vuelve a solicitar la clasificación.');title.textContent='Clasificación del informe · '+String(proposal.caseLabel||projectId);accessClassification(proposal.classification);classificationReason(proposal.reason);select.value=proposal.classification;change.checked=false;reason.value='';proposedLabel.textContent='Propuesta de IA: '+proposal.classification;proposedReason.textContent=proposal.reason;
    coverage.textContent=proposal.coverage?`${proposal.coverage.reportSections} secciones del informe · ${proposal.coverage.annexSections} del anexo · ${proposal.coverage.imagesExamined} de ${proposal.coverage.imagesRequested} imágenes examinadas · ${proposal.cacheUsed?'resultado guardado, cero solicitudes nuevas de IA':'una revisión IA'} · cero búsquedas externas.`:'';
    limits.replaceChildren(...(proposal.limitations||[]).map((text:string)=>element('p','Limitación: '+text)));suggestion.hidden=false;label.hidden=false;changeLabel.style.display='block';status.textContent=proposal.cacheUsed?'Propuesta guardada con fuentes vigentes. Valida la clasificación o reclasifica con tu explicación.':'Propuesta lista. Valida la clasificación o reclasifica con tu explicación.';
   }catch(e){if(current()){proposal=null;error.textContent=e instanceof Error&&e.name==='TimeoutError'?'La preparación o revisión de clasificación agotó su tiempo de espera. El expediente y el análisis preparado se conservan; consulta nuevamente el resultado antes de reintentar.':e instanceof Error?e.message:'No se pudo completar la revisión de IA.';const preparation=(e as any)?.phase==='PREPARATION';preparationFailure=preparation&&e instanceof Error?e:null;review.hidden=!preparation;retry.textContent=preparation?'Reintentar preparación del informe':'Reintentar revisión de IA';status.textContent=preparation?'El informe no está listo. Revisa el apartado señalado; la clasificación de acceso está pendiente.':'Clasificación pendiente de revisión.';retry.hidden=false;}}
   finally{if(current()){busy=false;update();}}
  };
  review.onclick=()=>{const failure=preparationFailure;if(!failure)return;stop(failure);if(failure.targetId)focusValidationTarget(failure.targetId);};
  select.onchange=update;change.onchange=update;reason.oninput=update;cancel.onclick=()=>stop('Generación cancelada. No se emitió el informe.');retry.onclick=()=>void prepare(true);dialog.addEventListener('cancel',event=>{event.preventDefault();cancel.click();});
  let decisionRequestId=crypto.randomUUID(),decisionKey='';
  confirm.onclick=async()=>{if(!current()||busy||!proposal||confirm.disabled)return;busy=true;error.textContent='';update();try{
   const mode=reclassifying()?'RECLASSIFY':'ACCEPT',nextKey=JSON.stringify([proposal.id,mode,select.value,mode==='RECLASSIFY'?classificationReason(reason.value):null]);if(nextKey!==decisionKey){decisionKey=nextKey;decisionRequestId=crypto.randomUUID();}status.textContent='Registrando tu decisión de clasificación…';const result=await request({action:'CONFIRM',projectId,module,proposalId:proposal.id,requestId:decisionRequestId,mode,classification:select.value,...(mode==='RECLASSIFY'?{reason:classificationReason(reason.value)}:{})});assertClassificationReview(result.review);
   if(result.review.validatedBy!==proposal.actorId||result.review.proposalId!==proposal.id||result.review.finalClassification!==select.value||result.review.mode!==mode)throw Error('No se confirmó la decisión para este informe.');
   if(current()){settled=true;cleanup();resolve({classification:result.review.finalClassification,decisionId:result.review.decisionId,review:result.review});}
  }catch(e){if(current())error.textContent=e instanceof Error?e.message:'No se confirmó la clasificación.';}finally{if(current()){busy=false;update();}}};
  document.body.append(dialog);dialog.showModal();cancel.focus();void prepare();
 });
}
