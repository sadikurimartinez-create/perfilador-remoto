import {NextRequest} from 'next/server';
import {handleWriteDiagnostic} from '@/services/pandillasWriteDiagnosticHttp';
export const runtime='nodejs';
export async function GET(request:NextRequest){return handleWriteDiagnostic(request,true);}
