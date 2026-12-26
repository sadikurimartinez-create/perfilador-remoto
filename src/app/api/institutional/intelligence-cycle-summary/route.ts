import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getInstitutionalAdminDb } from '@/lib/firebaseAdmin';
import { resolveInstitutionalSessionIdentity } from '@/services/institutionalSessionIdentityService';
import { authorizeInstitutionalProjectAccess } from '@/services/institutionalProjectAccessService';
import { validAuthorizationId } from '@/services/institutionalAuthorizationProjectionService';
import { feedbackIndicators } from '@/utils/perfiladorCycleControls';
import type { FeedbackEvaluation } from '@/types/perfiladorIntelligenceCycle';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
    const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }, token = (await cookies()).get('ceipol_session')?.value;
    if (!token)
        return NextResponse.json({ error: 'CYCLE_SESSION_REQUIRED' }, { status: 401, headers });
    try {
        const actor = await resolveInstitutionalSessionIdentity(token);
        if (!['ADMIN', 'SUPER_ADMIN'].includes(actor.role))
            throw Error('DENIED');
        const u = new URL(request.url), from = u.searchParams.get('from') ?? '', to = u.searchParams.get('to') ?? '', cursor = u.searchParams.get('cursor');
        const validDate = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
        if (!validDate(from) || !validDate(to) || from > to || cursor && !validAuthorizationId(cursor))
            throw Error('INVALID');
        const db = getInstitutionalAdminDb();
        let q = db.collection('projects').orderBy('__name__').limit(25);
        if (cursor)
            q = q.startAfter(db.doc('projects/' + cursor));
        const page = await q.get();
        const rows: any[] = [];
        for (const p of page.docs) {
            const grant = await authorizeInstitutionalProjectAccess({ projectId: p.id, sessionToken: token, action: 'READ' });
            if (!grant.allowed || grant.actor.institutionalUserId !== actor.institutionalUserId)
                continue;
            const feedback = (await db.doc('projects/' + p.id).collection('intelligence_cycle_feedback').get()).docs.map(d => d.data() as FeedbackEvaluation).filter(f => f.projectId === p.id && f.at.slice(0, 10) >= from && f.at.slice(0, 10) <= to);
            if (!feedback.length)
                continue;
            const indicators = feedbackIndicators(feedback);
            rows.push({ projectId: p.id, ...indicators, lessons: [...new Set(feedback.map(f => f.lessons))] });
        }
        const fresh = await resolveInstitutionalSessionIdentity(token);
        if (fresh.institutionalUserId !== actor.institutionalUserId || fresh.role !== actor.role)
            throw Error('DENIED');
        return NextResponse.json({ scope: 'AUTHORIZED_PROJECTS_ONLY', from, to, rows, nextCursor: page.size === 25 ? page.docs.at(-1)!.id : null, partial: page.size === 25, queriedAt: new Date().toISOString(), causalEffectEstablished: false }, { headers });
    }
    catch {
        return NextResponse.json({ error: 'CYCLE_SUMMARY_UNAVAILABLE' }, { status: 403, headers });
    }
}
