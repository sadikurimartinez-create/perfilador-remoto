import {NextRequest} from 'next/server';
import {handleWriteDiagnostic} from '@/services/pandillasWriteDiagnosticHttp';
// P27 TEMPORARY local development diagnostic; no grants or mutations.
export const runtime='nodejs';
export async function POST(request:NextRequest){return handleWriteDiagnostic(request);}
