import 'server-only';
import {randomUUID} from 'crypto';
import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {createContextualizationReviewLedger} from '@/utils/contextualizationReviewLedger';
import type {readPerfiladorTaskContext} from './perfiladorTaskContext';
import type {generatePerfiladorContext} from './perfiladorContextGeneration';

export async function recordPerfiladorAiAssistance(input:{projectId:string;actorId:string;mode:string;originalHumanText:string;result:unknown;generated:Pick<Awaited<ReturnType<typeof generatePerfiladorContext>>,'provider'|'model'|'governance'|'providerAttempts'>;basis:Awaited<ReturnType<typeof readPerfiladorTaskContext>>;suggestedText?:string;inputFile?:Record<string,unknown>}){
 if(input.basis.projectId!==input.projectId||!input.actorId)throw Error('PERFILADOR_ASSISTANCE_SCOPE_INVALID');
 const id=randomUUID(),createdAt=new Date().toISOString(),reviewLedger=createContextualizationReviewLedger({expedienteId:input.projectId,mode:input.mode,originalHumanText:input.originalHumanText,aiReview:input.generated.governance?.output??null,observations:JSON.stringify(input.result),suggestedText:input.suggestedText??null,createdAt});
 await getInstitutionalAdminDb().doc('perfilador_ai_assistance_runs/'+id).create({schema:'PERFILADOR_AI_ASSISTANCE_JOURNAL_V1',id,projectId:input.projectId,module:'Per',action:'AI_ASSISTANCE_GENERATED',actorId:input.actorId,createdAt,mode:input.mode,inputFingerprint:input.basis.inputFingerprint,inputSnapshot:input.basis.part.text,coverage:input.basis.coverage,originalHumanText:input.originalHumanText,inputFile:input.inputFile??null,result:input.result,provider:input.generated.provider,model:input.generated.model,providerAttempts:input.generated.providerAttempts??[],governance:input.generated.governance??null,reviewLedger,reviewStatus:'PENDING_HUMAN_REVIEW'});
 return id;
}
