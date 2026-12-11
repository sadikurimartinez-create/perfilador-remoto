'use client';
import {requiresAiDocumentClassification} from './documentClassificationReview';
import {chooseAiDocumentClassification} from './documentClassificationClient';
import {ACCESS_CLASSIFICATIONS,ACCESS_CLASSIFICATION_DESCRIPTIONS,accessClassification,assertDocumentGovernance,type AccessClassification,type DocumentGovernance,type DocumentModule} from './documentGovernance';
/** Explicit choice on every new generation; no default access classification. */
export function chooseDocumentClassification():Promise<AccessClassification>{
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','document-classification-title');
  dialog.style.cssText='max-width:32rem;width:calc(100% - 2rem);padding:1.6rem;border:1px solid #ccd7e0;border-radius:12px;background:white;color:#142e48;';
  const title=document.createElement('h2');title.id='document-classification-title';title.textContent='Clasificación de acceso del informe';title.style.cssText='font-size:1.3rem;font-weight:700;margin-bottom:1rem';
  const description=document.createElement('p');description.textContent='Selecciona la clasificación antes de generar. Se imprimirá en la carátula y como marca de agua diagonal en todas las páginas.';description.style.marginBottom='1rem';
  const label=document.createElement('label');label.textContent='Clasificación de acceso';
  const select=document.createElement('select');select.required=true;select.style.cssText='display:block;width:100%;padding:.7rem;margin:.5rem 0 1rem;background:white;border:1px solid #8798a5;border-radius:5px';
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Selecciona una clasificación';select.append(placeholder);
  for(const value of ACCESS_CLASSIFICATIONS){const option=document.createElement('option');option.value=value;option.textContent=value;select.append(option);}
  const explanation=document.createElement('p');explanation.id='document-classification-description';explanation.setAttribute('aria-live','polite');explanation.style.cssText='margin:0 0 1.2rem;padding:.8rem;background:#f0f5f8;border-left:3px solid #17618a';explanation.textContent='Selecciona una opción para consultar su explicación.';select.setAttribute('aria-describedby',explanation.id);
  label.append(select);const buttons=document.createElement('div');buttons.style.cssText='display:flex;justify-content:flex-end;gap:1rem';
  const cancel=document.createElement('button');cancel.textContent='Cancelar';cancel.type='button';
  const confirm=document.createElement('button');confirm.textContent='Clasificar y generar';confirm.type='button';confirm.disabled=true;confirm.style.cssText='padding:.7rem 1rem;background:#142e48;color:white;border-radius:5px';
  const cleanup=()=>{dialog.close();dialog.remove();};
  const stop=()=>{cleanup();reject(Error('Generación cancelada. No se generó el informe.'));};
  select.onchange=()=>{confirm.disabled=!select.value;explanation.textContent=select.value?ACCESS_CLASSIFICATION_DESCRIPTIONS[accessClassification(select.value)]:'Selecciona una opción para consultar su explicación.';};cancel.onclick=stop;
  dialog.addEventListener('cancel',event=>{event.preventDefault();stop();});
  confirm.onclick=()=>{const value=accessClassification(select.value);cleanup();resolve(value);};
  buttons.append(cancel,confirm);dialog.append(title,description,label,explanation,buttons);document.body.append(dialog);dialog.showModal();select.focus();
 });
}
export async function prepareGovernedDocument(scopeId:string,module:DocumentModule,selectedClassification?:AccessClassification,classificationDecisionId?:string):Promise<DocumentGovernance>{
 let classification=selectedClassification?accessClassification(selectedClassification):undefined;
 if(requiresAiDocumentClassification(module)&&!classificationDecisionId){const choice=await chooseAiDocumentClassification(scopeId,module);classification=choice.classification;classificationDecisionId=choice.decisionId;}
 classification=classification??await chooseDocumentClassification();const requestId=crypto.randomUUID();
 const response=await fetch('/api/institutional/document-governance',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({scopeId,module,classification,requestId,...(classificationDecisionId?{classificationDecisionId}:{})})});
 const body=await response.json();if(!response.ok)throw Error(/^CLASSIFICATION_/.test(body.error||'')?'Cambió la información o la revisión de clasificación. Vuelve a preparar el informe.':body.error==='DOCUMENT_INITIALS_IN_USE'?'Las iniciales del perfil coinciden con otra cuenta. Revisa tus iniciales antes de generar.':body.error==='DOCUMENT_INITIALS_REQUIRED'?'Completa tu nombre o tus iniciales en el perfil antes de generar.':'No se pudo asignar el folio y la clasificación. Vuelve a intentar.');
 assertDocumentGovernance(body.governance);return body.governance;
}
