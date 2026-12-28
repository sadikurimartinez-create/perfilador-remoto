import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { intelligenceCycleCommand, authorizeCycleDeliveryDownload } from '@/services/perfiladorIntelligenceCycleService';
import { CycleFieldError } from '@/utils/perfiladorCycleControls';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 180;
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
export async function POST(request: Request, { params }: {
    params: Promise<{
        id: string;
    }>;
}) {
    if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site')
        return NextResponse.json({ error: 'CYCLE_ACCESS_DENIED' }, { status: 403, headers });
    const session = (await cookies()).get('ceipol_session')?.value;
    if (!session)
        return NextResponse.json({ error: 'CYCLE_SESSION_REQUIRED', message: 'Tu sesión terminó. Inicia sesión para continuar.' }, { status: 401, headers });
    try {
        const reader = request.body?.getReader();
        if (!reader)
            throw Error('CYCLE_REQUEST_INVALID');
        const chunks: Uint8Array[] = [];
        let size = 0;
        for (;;) {
            const part = await reader.read();
            if (part.done)
                break;
            size += part.value.byteLength;
            if (size > 256000) {
                await reader.cancel();
                throw Error('CYCLE_REQUEST_CAPACITY');
            }
            chunks.push(part.value);
        }
        const text = Buffer.concat(chunks).toString('utf8');
        const body = JSON.parse(text);
        if (!body || Object.keys(body).sort().join('|') !== 'input|operation' || typeof body.operation !== 'string')
            throw Error('CYCLE_REQUEST_INVALID');
        if(!['READ','SUMMARY'].includes(body.operation))return NextResponse.json({error:'ANALYTICAL_REVIEW_RETIRED',message:'La revisión analítica fue retirada. Completa los módulos y utiliza el generador de PDF o Word.'},{status:410,headers});
        return NextResponse.json(await intelligenceCycleCommand((await params).id, session, body.operation, body.input), { headers });
    }
    catch (error) {
        if (error instanceof CycleFieldError)
            return NextResponse.json({ error: 'CYCLE_FIELD_INVALID', message: error.message, fields: { [error.field]: error.message } }, { status: 409, headers });
        const failures = (error as any)?.attempts;
        if (Array.isArray(failures)) {
            const denied = failures.find((a: any) => a.category === 'REJECTED' && [400, 401, 402, 403].includes(a.httpStatus));
            if (denied)
                return NextResponse.json({ error: 'CYCLE_PROVIDER_REJECTED', message: 'La API de IA rechazó la solicitud (HTTP ' + denied.httpStatus + '). No se guardó un análisis ni se inició una emisión.', fields: { analysis: 'Revisa la conexión y el diagnóstico de la API antes de reintentar.' }, providerFailure: denied.apiFailure ?? { httpStatus: denied.httpStatus, errorMessage: null, reason: null, details: [] } }, { status: 503, headers });
            if(failures.some((a:any)=>a.category==='INVALID_RESPONSE'))return NextResponse.json({error:'CYCLE_PROPOSAL_REJECTED',message:'La propuesta de IA no cumplió el contrato analítico. No se guardó ni aceptó un análisis.',fields:{analysis:'Revisa los soportes y el alcance de las fuentes antes de preparar otra propuesta.'}},{status:422,headers});
        }
        const code = error instanceof Error && /^[A-Z][A-Z0-9_]+$/.test(error.message) ? error.message : 'CYCLE_OPERATION_UNAVAILABLE';
        console.error('[INTELLIGENCE CYCLE]', code);
        return NextResponse.json({ error: code, message: code.startsWith('TASKING_') ? 'Confirma el encargo vigente en Objetivo y planeación.' : code === 'CYCLE_VERSION_CONFLICT' ? 'Otro analista actualizó el ciclo. Tu captura se conserva; consulta la versión actual.' : 'No se confirmó esta operación. La captura y los registros anteriores se conservan; revisa el estado antes de reintentar.' }, { status: 409, headers });
    }
}
export async function GET(request: Request, { params }: {
    params: Promise<{
        id: string;
    }>;
}) {
    if (request.headers.get('sec-fetch-site') === 'cross-site')
        return new Response('No autorizado', { status: 403, headers });
    const session = (await cookies()).get('ceipol_session')?.value;
    if (!session)
        return new Response('Inicia sesión para descargar esta entrega.', { status: 401, headers });
    try {
        const url = new URL(request.url);
        if ([...url.searchParams.keys()].sort().join('|') !== 'deliveryId|format')
            throw Error('CYCLE_DOWNLOAD_INVALID');
        const target = new URL(await authorizeCycleDeliveryDownload((await params).id, session, url.searchParams.get('deliveryId')!, url.searchParams.get('format') as 'PDF' | 'WORD' | 'ZIP'));
        if (target.protocol !== 'https:' || target.hostname !== 'storage.googleapis.com')
            throw Error('CYCLE_DOWNLOAD_INVALID');
        const response = NextResponse.redirect(target, 303);
        for (const [k, v] of Object.entries(headers))
            response.headers.set(k, v);
        response.headers.set('Referrer-Policy', 'no-referrer');
        return response;
    }
    catch {
        return new Response('La entrega caducó, fue revocada o ya no tienes autorización. Actualiza el panel; no se modificó el informe.', { status: 403, headers });
    }
}
