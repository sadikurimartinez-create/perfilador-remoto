'use server';
import { cookies } from 'next/headers';
import { createPandillasAutonomousCustody } from '@/services/pandillasAutonomousCustody';

export async function listPandillasWriteCustodies() {
  return createPandillasAutonomousCustody().list((await cookies()).get('ceipol_session')?.value);
}
export async function createPandillasMasterInCustody(input: { custodyProjectId: string; operationId: string; influenceSelection?:import('@/modules/pandillas/pandillasInfluenceSelection').InfluenceChoice; data: Record<string, unknown> }) {
  try{return await createPandillasAutonomousCustody().create((await cookies()).get('ceipol_session')?.value, input);}
  catch(error){
    const code=error instanceof Error?error.message:'';
    const known=['PANDILLAS_OPERATION_INVALID','PANDILLAS_OPERATION_CONFLICT','PANDILLAS_OPERATION_DIVERGENT','PANDILLAS_AUTHORITY_CHANGED','PANDILLAS_CUSTODY_INVALID','PANDILLAS_CUSTODY_ACCESS_DENIED','PANDILLAS_CUSTODY_UNAVAILABLE','PANDILLAS_CREATE_METADATA_FORBIDDEN','PANDILLAS_CREATE_MASTER_FIRST','PANDILLAS_NAME_INVALID','PANDILLAS_CREATION_UNCONFIRMED','PANDILLAS_CREATION_AUTHORITY_UNCERTAIN','PANDILLAS_VERSION_CONFLICT','GANG_ACCESS_DENIED','GANG_PROJECT_UNAVAILABLE','PROJECT_ACCESS_UNAUTHENTICATED','PROJECT_ACCESS_IDENTITY_NOT_FOUND','PROJECT_ACCESS_REVOKED','PROJECT_ACCESS_UNAVAILABLE','INFLUENCE_SELECTION_INVALID','INFLUENCE_GEOMETRY_UNAVAILABLE'];
    const safeCode=known.includes(code)?code:'PANDILLAS_WRITE_UNCONFIRMED';
    console.warn('[PANDILLAS_CREATE_RESULT]',safeCode);
    return {mutationStatus:known.includes(code)&&!['PANDILLAS_CREATION_UNCONFIRMED','PANDILLAS_CREATION_AUTHORITY_UNCERTAIN'].includes(code)?'REJECTED' as const:'UNCONFIRMED' as const,code:safeCode};
  }
}
