import type {PlacesAnalysisResult} from '@/lib/googlePlaces';
const reviewStatus:Record<string,string>={AVAILABLE:'Reseñas disponibles',NO_REVIEWS:'Google no entregó reseñas',NO_TEXT_REVIEWS:'No se entregaron reseñas con texto',AUTH_ERROR:'Acceso a reseñas rechazado',QUOTA_ERROR:'Cuota del proveedor agotada',PROVIDER_ERROR:'Error al consultar reseñas',INVALID_RESPONSE:'Respuesta de reseñas inválida'};
export function GooglePlacesSourcePanel({data}:{data:PlacesAnalysisResult&{error?:string}}){
 const places=[...(data.escuelas??[]),...(data.expendiosAlcohol??[]),...(data.chatarrerasOTalleres??[]),...(data.otros??[])];
 return <section className="rounded-lg border border-slate-700 p-3 text-sm">
  <strong>Google Maps — establecimientos y reseñas</strong>
  {!data.acquisition?<p>No fue posible adquirir este insumo: {data.error??'estado no disponible'}. No significa que no existan negocios o reseñas.</p>:<>
   <p>Lugares dentro del círculo: {data.acquisition.accepted}. Reseñas con texto: {places.reduce((n,p)=>n+(p.reviews?.length??0),0)}. Consultas de detalle fallidas: {data.acquisition.detailsFailed}.</p>
   <p>Consulta: {data.query?.radiusMeters} m. Adquisición: {data.acquisition.acquiredAt}. Resultados seleccionados por Google, no un inventario completo. Hasta cinco reseñas por lugar, opiniones de usuarios pendientes de revisión.</p>
   {(data.attributions??[]).map((item,index)=><p key={index}>{item.url?<a href={item.url} target="_blank" rel="noreferrer">{item.text}</a>:item.text}</p>)}
   {data.acquisition.resultLimitReached&&<p>Se alcanzó un límite de resultados o una página quedó pendiente. La consulta puede omitir establecimientos.</p>}
   {data.reviewAnalysis&&<div className="mt-2">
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
      <p>{review.text}</p>
      <p>{review.authorProfileUrl?<a href={review.authorProfileUrl} target="_blank" rel="noreferrer">{review.authorName??'Autor en Google Maps'}</a>:review.authorName??'Autor no disponible'} · {review.publishedAt?.slice(0,10)??'Fecha no disponible'} · {review.rating??'Sin calificación'}/5 · <a href={review.sourceUrl??place.googleMapsUrl} target="_blank" rel="noreferrer">Fuente: Google Maps</a></p>
     </blockquote>)}
    </article>)}
   </details>
  </>}
 </section>;
}
