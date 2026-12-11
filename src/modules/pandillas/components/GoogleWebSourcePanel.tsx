export function GoogleWebSourcePanel({ data }: { data: any }) {
  const usable = ['GROUNDED', 'PARTIAL'].includes(data.status);
  return <section className="rounded border p-3 space-y-2">
    <h4 className="font-semibold">Google Search · Contexto sobre riñas</h4>
    <p>Estado: {data.status ?? 'FAILED'} {data.error ?? ''} · {data.sources?.length ?? 0} fuentes citadas.</p>
    <p>Síntesis de IA pendiente de revisión. Las menciones no acreditan ubicación dentro del radio, afiliación ni culpabilidad. Una búsqueda fallida no significa ausencia de hechos.</p>
    {usable && (data.citations ?? []).map((citation: any, index: number) => <article key={index}>
      <p>{citation.text}</p>
      {(citation.sourceIds ?? []).map((id: string) => {
        const source = data.sources?.find((s: any) => s.id === id);
        return source ? <a className="underline mr-2" key={id} href={source.url} target="_blank" rel="noopener noreferrer">{id}: {source.title}</a> : null;
      })}
    </article>)}
    {(data.limitations ?? []).map((text: string, index: number) => <p key={index}>{text}</p>)}
    {data.searchEntryPoint && <iframe title="Sugerencias de Google Search" sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={data.searchEntryPoint} className="w-full border-0" style={{ height: 180 }} referrerPolicy="no-referrer" />}
  </section>;
}
