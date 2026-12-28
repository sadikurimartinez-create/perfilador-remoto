import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomUUID, createHash } from 'node:crypto';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { getInstitutionalAdminBucket, getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { validAuthorizationId } from '@/services/institutionalAuthorizationProjectionService';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** Follow-up evidence is a separate append-only namespace, including for closed case documents. */
export async function POST(request:Request){
 const headers={'Cache-Control':'private,no-store'};
 if(request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'CYCLE_UPLOAD_DENIED'},{status:403,headers});
 if(!(await cookies()).get('ceipol_session')?.value)return NextResponse.json({error:'CYCLE_SESSION_REQUIRED'},{status:401,headers});
 return NextResponse.json({error:'ANALYTICAL_REVIEW_RETIRED',message:'Agrega imágenes y archivos en los módulos de captura del expediente. La revisión analítica fue retirada.'},{status:410,headers});
}
export async function GET(request: Request, { params }: {
    params: Promise<{
        id: string;
    }>;
}) {
    const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
    if (request.headers.get('sec-fetch-site') === 'cross-site')
        return new Response('No autorizado', { status: 403, headers });
    const token = (await cookies()).get('ceipol_session')?.value;
    if (!token)
        return new Response('Inicia sesión.', { status: 401, headers });
    try {
        const projectId = (await params).id, url = new URL(request.url), id = url.searchParams.get('id');
        if ([...url.searchParams.keys()].join() !== 'id' || !validAuthorizationId(id))
            throw Error('INVALID');
        const grant = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: token, action: 'READ' });
        if (!grant.allowed)
            throw Error('DENIED');
        const record = (await getInstitutionalAdminDb().doc(`projects/${projectId}/intelligence_cycle_evidence/${id}`).get()).data();
        if (!record || record.projectId !== projectId || record.deleted || record.lifecycleDeletionPending || !record.storagePath.startsWith(`projects/${projectId}/intelligence-cycle/evidence/`))
            throw Error('UNAVAILABLE');
        const file = getInstitutionalAdminBucket().file(record.storagePath), [meta] = await file.getMetadata();
        if (Number(meta.size) !== record.sizeBytes || meta.metadata?.sha256 !== record.sha256)
            throw Error('INTEGRITY');
        const [target] = await file.getSignedUrl({ version: 'v4', action: 'read', expires: Date.now() + 60000, responseType: record.mimeType, responseDisposition: 'attachment; filename="evidencia-' + id + '.' + (({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[record.mimeType] ?? 'bin') + '"' });
        const fresh = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: token, action: 'READ' });
        if (!fresh.allowed || fresh.actor.institutionalUserId !== grant.actor.institutionalUserId)
            throw Error('DENIED');
        const destination = new URL(target);
        if (destination.protocol !== 'https:' || destination.hostname !== 'storage.googleapis.com')
            throw Error('INVALID');
        const response = NextResponse.redirect(destination, 303);
        for (const [k, v] of Object.entries(headers))
            response.headers.set(k, v);
        return response;
    }
    catch {
        return new Response('El soporte no está disponible o ya no tienes autorización.', { status: 403, headers });
    }
}
