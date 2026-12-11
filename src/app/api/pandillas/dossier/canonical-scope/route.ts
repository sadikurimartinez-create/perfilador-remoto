import {NextRequest} from 'next/server';
import {handleWriteDiagnostic} from '@/services/pandillasWriteDiagnosticHttp';
// Local administrative self-scope receipt. No grants or member reads.
export const runtime='nodejs';
export async function POST(request:NextRequest){return handleWriteDiagnostic(request,true);}
