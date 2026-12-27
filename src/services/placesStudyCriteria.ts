import 'server-only';
import {documentaryEvidenceCards} from '@/utils/perfiladorAnalyticalBridge';
import type {PlacesStudyCriteria} from '@/lib/placesReviewAnalysis';
/** Use the authorized, current predecessor context. No browser-provided objective,
 * stale source, prior machine proposal or generated review becomes corroboration. */
export function buildPlacesStudyCriteria(context:any):PlacesStudyCriteria|null {
 const purpose=context?.purpose;
 if(typeof purpose?.text!=='string'||!purpose.text.trim())return null;
 const cards=documentaryEvidenceCards(context.records??[],'Ámbito del expediente');
 const supportingInputs=cards.filter(card=>card.source!=='OSINT').map(card=>({id:card.id,source:card.source,text:card.summary+'\nLímite de fuente: '+card.limitation}));
 // Keep the complete literal predecessor context: a real corridor can contain
 // hundreds of DENUE entries. Do not silently discard them to fit a small UI limit.
 if(context.businesses?.length)supportingInputs.push({id:'native-denue-geography:'+context.fingerprint,source:'DENUE',text:JSON.stringify({state:context.statuses?.denue,entries:context.businesses,limitation:'Coordenadas y giro del directorio; cercanía no verifica identidad entre establecimientos ni acredita delitos, aforo o causalidad.'})});
 if(Buffer.byteLength(JSON.stringify(supportingInputs),'utf8')>1500000)throw Error('PLACES_STUDY_CONTEXT_LIMIT');
 return {instruction:purpose.text,objectiveId:purpose.id,objectiveVersion:purpose.version,contextFingerprint:context.fingerprint,sourceStates:context.statuses,supportingInputs};
}
