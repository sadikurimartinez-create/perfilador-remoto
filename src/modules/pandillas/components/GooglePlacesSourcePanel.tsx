import type {PlacesAnalysisResult} from '@/lib/googlePlaces';
const reviewStatus:Record<string,string>={AVAILABLE:'Reseñas disponibles',NO_REVIEWS:'Google no entregó reseñas',NO_TEXT_REVIEWS:'No se entregaron reseñas con texto',AUTH_ERROR:'Acceso a reseñas rechazado',QUOTA_ERROR:'Cuota del proveedor agotada',PROVIDER_ERROR:'Error al consultar reseñas',INVALID_RESPONSE:'Respuesta de reseñas inválida'};
export function GooglePlacesSourcePanel({data}:{data:PlacesAnalysisResult&{error?:string}}){
 const places=[...(data.escuelas??[]),...(data.expendiosAlcohol??[]),...(data.chatarrerasOTalleres??[]),...(data.otros??[])];
 return <section className="rounded-lg border border-slate-700 p-3 text-sm">
  <strong>Google Maps — establecimientos y reseñas</strong>
  {!data.acquisition?<p>No fue posible adquirir este insumo: {data.error??'estado no disponible'}. No significa que no existan negocios o reseñas.</p>:<>
   <p>Lugares dentro del círculo: {data.acquisition.accepted}. Reseñas con texto: {places.reduce((n,p)=>n+(p.reviews?.length??0),0)}. Consultas de detalle fallidas: {data.acquisition.detailsFailed}.</p>
   <p>Consulta: {data.query?.radiusMeters} m. Adquisición: {data.acquisition.acquiredAt}. Resultados seleccionados por Google, no un inventario completo. Hasta cinco reseñas por lugar, opiniones de usuarios pendientes de revisión.</p>
   {data.acquisition.apiVersion==='PLACES_API_NEW_V1'&&<p>Hasta {data.acquisition.maximumPlaces} negocios por consulta. Google selecciona las reseñas por relevancia; no son necesariamente las más recientes ni el historial completo.</p>}
   {(data.attributions??[]).map((item,index)=><p key={index}>{item.url?<a href={item.url} target="_blank" rel="noreferrer">{item.text}</a>:item.text}</p>)}
   {data.acquisition.resultLimitReached&&<p>Se alcanzó un límite de resultados o una página quedó pendiente. La consulta puede omitir establecimientos.</p>}
   {data.reviewAnalysis&&<div className="mt-2">
    {data.reviewAnalysis.studyObjective&&<p><strong>Objeto de Estudio:</strong> {data.reviewAnalysis.studyObjective.text}</p>}
    {data.reviewAnalysis.status==='OBJECTIVE_REQUIRED'&&<p role="alert" className="text-red-500">Confirma el Objeto de Estudio del expediente para evaluar los comentarios. Los negocios y las reseñas adquiridas se conservan.</p>}
    {data.reviewAnalysis.status==='CONTEXT_UNAVAILABLE'&&<p role="alert" className="text-red-500">No fue posible verificar el contexto del expediente para cruzar las reseñas. Sus textos se conservan; vuelve a consultar cuando esté disponible.</p>}
    <strong>Análisis de reseñas: {data.reviewAnalysis.status==='ANALYZED'?'disponible, pendiente de revisión':data.reviewAnalysis.status==='NO_REVIEW_TEXT'?'sin textos para analizar':'no disponible'}</strong>
    <p>Reseñas de entrada: {data.reviewAnalysis.inputReviews??0}. Lotes de análisis: {data.reviewAnalysis.batchCount??0}. {data.reviewAnalysis.status==='ANALYZED'?`Reseñas omitidas: ${data.reviewAnalysis.omittedReviews??0}.`:'El análisis no está certificado como completado.'}</p>
    {(data.reviewAnalysis.themes??[]).map((theme,index)=><p key={index}>{theme.theme} · {theme.reviewIds.length} reseñas de respaldo: {theme.reviewIds.map((id,i)=><a key={id} className="mr-2 underline" href={`#places-review-${id}`}>ver reseña {i+1}</a>)}</p>)}
    {(data.reviewAnalysis.limitations??[]).map((limitation,index)=><p key={index}>{limitation}</p>)}
   </div>}
   <details className="mt-2"><summary>Consultar negocios, reseñas y procedencia</summary>
    {places.map(place=><article key={place.placeId} className="mt-3 border-t border-slate-700 pt-2">
     <a href={place.googleMapsUrl} target="_blank" rel="noreferrer">{place.nombre} — Google Maps</a>
     <p>{place.direccion}. {reviewStatus[place.reviewsStatus??'']??'Estado de reseñas no disponible'}.</p>
     {(place.attributions??[]).map((item,index)=><p key={index}>{item.url?<a href={item.url} target="_blank" rel="noreferrer">{item.text}</a>:item.text}</p>)}
     {(place.reviews??[]).map(review=><blockquote key={review.reviewId} id={`places-review-${review.reviewId}`} className="mt-2 border-l-2 border-slate-600 pl-2">
      {review.authorPhotoUrl&&<img src={review.authorPhotoUrl} width={24} height={24} loading="lazy" referrerPolicy="no-referrer" alt={review.authorName??'Autor de la reseña'}/>}
      <p>{review.text}</p>
      <p>{review.authorProfileUrl?<a href={review.authorProfileUrl} target="_blank" rel="noreferrer">{review.authorName??'Autor en Google Maps'}</a>:review.authorName??'Autor no disponible'} · {review.publishedAt?.slice(0,10)??'Fecha no disponible'} · {review.rating??'Sin calificación'}/5 · <a href={review.sourceUrl??place.googleMapsUrl} target="_blank" rel="noreferrer">Fuente: Google Maps</a></p>
      {(data.reviewAnalysis?.assessments??[]).filter(a=>a.reviewId===review.reviewId).map(a=><div key={a.reviewId}>
       <p><strong>{a.relevance==='RELATED'?'Relacionada con el objeto':a.relevance==='NOT_RELATED'?'Fuera del objeto':'Relación por verificar'}:</strong> {a.objectiveConnection}</p>
       {a.evidenceExcerpt&&<p>Fragmento pertinente: «{a.evidenceExcerpt}». Aspecto del objeto: {a.objectiveAspect}</p>}
       {a.relations.map((relation,index)=><p key={index}>Cruce {relation.source}: {relation.explanation} Límite: {relation.limitation}</p>)}
       {a.crossGap&&<p>Por comprobar: {a.crossGap}</p>}
       {a.temporalStatus==='OUTSIDE_REQUESTED_WINDOW'&&<p>La publicación está fuera del periodo solicitado; sirve como antecedente, no acredita condiciones actuales.</p>}
       <p>Opinión de usuario; interpretación pendiente de revisión del analista.</p>
      </div>)}
     </blockquote>)}
    </article>)}
   </details>
  </>}
 </section>;
}
