/** Bounded provider diagnostics. Never include a request, authentication header or raw response. */
export async function googleApiFailureDiagnostic(response: Response, secretValues: string[] = []) {
    const clean = (v: unknown) => typeof v === 'string' ? secretValues.filter(s => s.length > 5).reduce((text, secret) => text.split(secret).join('[reservado]'), v).replace(/([?&](?:key|token|api_key|X-Goog-Signature)=)[^&\s]+/gi, '$1[reservado]').replace(/\bBearer\s+\S+/gi, 'Bearer [reservado]').slice(0, 800) : null;
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
        if (reader)
            for (;;) {
                const part = await reader.read();
                if (part.done)
                    break;
                size += part.value.byteLength;
                if (size > 32768)
                    return { httpStatus: response.status, errorMessage: null, reason: null, details: [], responseTruncated: true };
                chunks.push(part.value);
            }
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')), error = body?.error;
        const details = Array.isArray(error?.details) ? error.details.slice(0, 8).map((d: any) => ({ type: clean(d?.['@type']), reason: clean(d?.reason), domain: clean(d?.domain), service: clean(d?.metadata?.service), resource: clean(d?.metadata?.resource), consumer: clean(d?.metadata?.consumer) })) : [];
        return { httpStatus: response.status, errorMessage: clean(error?.message), reason: clean(error?.status) ?? clean(error?.errors?.[0]?.reason) ?? details.find((d: any) => d.reason)?.reason ?? null, details, responseTruncated: false };
    }
    catch {
        return { httpStatus: response.status, errorMessage: null, reason: null, details: [], responseTruncated: false };
    }
    finally {
        await reader?.cancel().catch(() => { });
    }
}
