export function RssNewsSourcePanel({data}:{data:any}){
 const acquisition=data.acquisition,articles=acquisition?.articles??[],checks=acquisition?.checks??[];
 return <section className="rounded border p-3 space-y-2"><h4 className="font-semibold">Prensa · RSS</h4>
  <p>Adquisición: {acquisition?.status??'FAILED'} · {articles.length} artículos candidatos · {checks.filter((c:any)=>c.status==='FAILED').length} fuentes fallidas.</p>
  <p>Coincidencia textual con la colonia{data.reportCriteria?' en los artículos entregados por los feeds':' en los últimos 30 días'}. No acredita ubicación dentro del radio ni relación con una pandilla. Reportes pendientes de corroboración.</p>
  {data.publicationPeriodCoverage&&<p>Periodo solicitado: {data.publicationPeriodCoverage.requestedPeriod.from} a {data.publicationPeriodCoverage.requestedPeriod.to}.
    {' '}Publicaciones dentro: {data.publicationPeriodCoverage.withinPublicationPeriod}; fuera: {data.publicationPeriodCoverage.outsidePublicationPeriod}; sin fecha: {data.publicationPeriodCoverage.unknownPublicationDate}.
    {' '}Clasificación por publicación en UTC, no por fecha del hecho. Los feeds no constituyen un archivo histórico completo; se conservan los antecedentes y las fechas desconocidas.</p>}
  <p>Análisis IA: {data.analysis?.status??'UNAVAILABLE'} · {data.analysis?.inputArticles??0} artículos de entrada. {data.analysis?.error??data.error??''}</p>
  {(data.analysis?.findings??[]).map((finding:any,i:number)=><p key={i}>{finding.summary} {finding.articleIds.map((id:string)=><a className="underline mr-2" key={id} href={`#${id}`}>Fuente</a>)}</p>)}
  {(data.analysis?.limitations??[]).map((text:string,i:number)=><p key={i}>{text}</p>)}
  <details><summary>Artículos y procedencia ({articles.length})</summary>{articles.map((a:any)=><article id={a.id} key={a.id} className="my-2"><a className="underline" href={a.link} target="_blank" rel="noopener noreferrer">{a.title}</a><p>{a.source} · {a.publishedAt??'Fecha no informada'} · Consultado: {a.acquiredAt}</p></article>)}</details>
  <details><summary>Estado de cada feed ({checks.length})</summary>{checks.map((c:any)=><p key={c.sourceId}>{c.name}: {c.status} {c.error??''} · recibidos {c.received}, candidatos {c.accepted}, antiguos {c.stale}, sin fecha {c.undated}, sin coincidencia {c.unmatched}</p>)}</details>
 </section>;
}
