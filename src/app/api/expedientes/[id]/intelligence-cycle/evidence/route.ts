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
export async function POST(request: Request, { params }: {
    params: Promise<{
        id: string;
    }>;
}) {
    const headers = { 'Cache-Control': 'private, no-store' };
    if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site')
        return NextResponse.json({ error: 'CYCLE_UPLOAD_DENIED' }, { status: 403, headers });
    const token = (await cookies()).get('ceipol_session')?.value;
    if (!token)
        return NextResponse.json({ error: 'CYCLE_SESSION_REQUIRED' }, { status: 401, headers });
    try {
        const projectId = (await params).id, grant = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: token, action: 'WRITE' });
        if (!grant.allowed)
            throw Error('CYCLE_UPLOAD_DENIED');
        if (Number(request.headers.get('content-length')) > 3500000)
            throw Error('CYCLE_UPLOAD_CAPACITY');
        const form = await request.formData(), file = form.get('file'), description = form.get('description');
        if (!(file instanceof File) || file.size < 1 || file.size > 3000000 || typeof description !== 'string' || description.trim().length < 20 || description.length > 2000)
            throw Error('CYCLE_UPLOAD_INVALID');
        const bytes = Buffer.from(await file.arrayBuffer());
        let extension: string;
        if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            const meta = await sharp(bytes, { limitInputPixels: 40000000, failOn: 'error' }).metadata();
            if (!['jpeg', 'png', 'webp'].includes(meta.format ?? ''))
                throw Error('CYCLE_UPLOAD_INVALID');
            if (file.type !== 'image/' + meta.format)
                throw Error('CYCLE_UPLOAD_INVALID');
            extension = meta.format === 'jpeg' ? 'jpg' : meta.format!;
        }
        else if (file.type === 'application/pdf') {
            const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
            if (!doc.getPageCount() || doc.getPageCount() > 100)
                throw Error('CYCLE_UPLOAD_INVALID');
            extension = 'pdf';
        }
        else
            throw Error('CYCLE_UPLOAD_INVALID');
        const id = randomUUID(), at = new Date().toISOString(), hash = 'sha256:' + createHash('sha256').update(bytes).digest('hex'), path = `projects/${projectId}/intelligence-cycle/evidence/${id}.${extension}`;
        await getInstitutionalAdminBucket().file(path).save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 }, metadata: { contentType: file.type, cacheControl: 'private, no-store', metadata: { projectId, sha256: hash } } });
        const fresh = await authorizeInstitutionalProjectAccess({ projectId, sessionToken: token, action: 'WRITE' });
        if (!fresh.allowed || fresh.actor.institutionalUserId !== grant.actor.institutionalUserId)
            throw Error('CYCLE_UPLOAD_DENIED');
        await getInstitutionalAdminDb().runTransaction(async (tx) => {
            const project = (await tx.get(getInstitutionalAdminDb().doc('projects/' + projectId))).data();
            if (!project || project.deleted || project.estado === 'ARCHIVADO' || project.status === 'ARCHIVADO' || project.lifecycleDeletionPending)
                throw Error('CYCLE_UPLOAD_DENIED');
            tx.create(getInstitutionalAdminDb().doc(`projects/${projectId}/intelligence_cycle_evidence/${id}`), { id, projectId, description: description.trim(), storagePath: path, sha256: hash, mimeType: file.type, sizeBytes: bytes.length, createdAt: at, createdBy: 'user:' + grant.actor.institutionalUserId, claimStatus: 'ANALYST_DECLARED_NOT_AUTOMATICALLY_VERIFIED' });
            tx.create(getInstitutionalAdminDb().collection('audit_logs').doc(), { projectId, action: 'INTELLIGENCE_FOLLOWUP_EVIDENCE_ADDED', id, actor: 'user:' + grant.actor.institutionalUserId, at });
        });
        return NextResponse.json({ id: 'intelligence_cycle_evidence/' + id, status: 'STORED' }, { headers });
    }
    catch (error) {
        const code = error instanceof Error ? error.message : '';
        return NextResponse.json({ error: code.startsWith('CYCLE_') ? code : 'CYCLE_UPLOAD_UNAVAILABLE', message: 'No se confirmó el archivo. Usa una imagen o PDF de hasta 3 MB y una descripción de al menos 20 caracteres; tu captura se conserva.' }, { status: 409, headers });
    }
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
