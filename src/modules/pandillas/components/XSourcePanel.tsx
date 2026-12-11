export function XSourcePanel({data}:{data:any}){
 const acquisition=data.acquisition,posts=data.posts??[];
 return <section className="rounded border p-3 space-y-2"><h4 className="font-semibold">X · Publicaciones públicas</h4>
  {acquisition?.status==='DISABLED'&&<p>Pendiente de habilitación y validación. No se ejecutó el barrido de X.</p>}
  <p>Adquisición: {acquisition?.status??'FAILED'} {data.error??''} · {posts.length} publicaciones candidatas · {acquisition?.pagesFetched??0} páginas consultadas.</p>
  <p>Ventana de búsqueda reciente: hasta siete días. No es un archivo completo ni una escucha continua. {acquisition?.paginationRemaining?'Hay más resultados sin consultar por el límite de páginas.':''}</p>
  <p>Con punto dentro del círculo: {data.spatialCoverage?.pointWithinCircle??0} · Sin ubicación confirmada: {data.spatialCoverage?.unconfirmed??0} · Fuera del círculo excluidas: {data.spatialCoverage?.outsideExcluded??0}.</p>
  <p>Mencionar una colonia no acredita que el hecho ocurrió dentro del radio ni relación con una pandilla. Contenido pendiente de corroboración.</p>
  {acquisition?.failure&&<p>Adquisición incompleta: {acquisition.failure.technicalCode??acquisition.failure.reason}</p>}
  <p>Análisis IA: {data.analysis?.status??'UNAVAILABLE'} · Entrada: {data.analysis?.inputPosts??0} publicaciones. {data.analysis?.error??''}</p>
  {(data.analysis?.findings??[]).map((f:any,i:number)=><p key={i}>{f.summary} {f.postIds.map((id:string)=><a className="underline mr-2" key={id} href={`#x-post-${id}`}>Fuente</a>)}</p>)}
  {(data.analysis?.limitations??[]).map((v:string,i:number)=><p key={i}>{v}</p>)}
  <details><summary>Publicaciones y procedencia</summary>{posts.map((p:any)=><article id={`x-post-${p.id}`} key={p.id} className="my-2"><a className="underline" href={p.sourceUrl} target="_blank" rel="noopener noreferrer">Publicación {p.id}</a><p>{p.authorUsername?`@${p.authorUsername}`:`ID de autor ${p.author_id}`} · Publicado: {p.created_at} · Consultado: {p.acquiredAt}</p><p>{p.text}</p><p>{p.circleStatus}</p></article>)}</details>
 </section>;
}
