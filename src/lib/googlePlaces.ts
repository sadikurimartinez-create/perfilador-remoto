export type PlaceCategory =
  | "escuela"
  | "expendioAlcohol"
  | "chatarreraOTaller"
  | "otro";

export type PlaceSummary = {
  placeId: string;
  nombre: string;
  direccion: string;
  lat: number;
  lng: number;
  types?: string[];
  businessStatus?: string;
  openingHours?: {
    openNow?: boolean;
    weekdayText?: string[];
  };
  rating?: number;
  userRatingsTotal?: number;
  categoria: PlaceCategory;
  fuente: "GOOGLE_PLACES";
  resenasOsint?: string[];
  reviews?: GooglePlaceReviewSummary[];
  reviewsStatus?: 'AVAILABLE' | 'NO_REVIEWS' | 'NO_TEXT_REVIEWS' | 'AUTH_ERROR' | 'QUOTA_ERROR' | 'PROVIDER_ERROR' | 'INVALID_RESPONSE';
  sourceReference?: string;
  googleMapsUrl?: string;
  acquiredAt?: string;
  attributions?: Array<{text:string;url:string|null}>;
};

export type GooglePlaceReviewSummary = {
  reviewId: string;
  placeId: string;
  text: string;
  rating?: number;
  publishedAt?: string | null;
  relativeTimeDescription?: string | null;
  sourceReference: string;
  sourceUrl?: string;
  authorName?: string | null;
  authorProfileUrl?: string | null;
  language?: string | null;
};

export type PlacesAnalysisResult = {
  escuelas: PlaceSummary[];
  expendiosAlcohol: PlaceSummary[];
  chatarrerasOTalleres: PlaceSummary[];
  otros: PlaceSummary[];
  attributions?: Array<{text:string;url:string|null}>;
  query?: {lat:number;lng:number;radiusMeters:number};
  reviewAnalysis?: {status:string;model?:string;themes?:Array<{theme:string;reviewIds:string[];sourceReferences:string[]}>;limitations?:string[];inputReviews?:number;omittedReviews?:number;batchCount?:number;reviewStatus?:string;error?:string};
  acquisition?: {status:'SUCCESS'|'EMPTY'|'PARTIAL';acquiredAt:string;pagesFetched:number;received:number;accepted:number;outsideRadius:number;invalidRecords:number;duplicates:number;detailsFailed:number;resultLimitReached:boolean;inventoryComplete:false;maximumPlaces:60;maximumReviewsPerPlace:5;pageFailure?:string};
};

const GOOGLE_PLACES_BASE_URL =
  "https://maps.googleapis.com/maps/api/place/nearbysearch/json";

const GOOGLE_PLACE_DETAILS_URL =
  "https://maps.googleapis.com/maps/api/place/details/json";

function getMapsApiKey(): string | null {
  return (
    process.env.GOOGLE_MAPS_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ??
    null
  );
}

function classifyPlace(types: string[], name: string): PlaceCategory {
  const normTypes = types.map((t) => t.toLowerCase());
  const normName = name.toLowerCase();

  if (
    normTypes.includes("school") ||
    normTypes.includes("university") ||
    /escuela|colegio|universidad|jard[ií]n de niñ|kinder/.test(normName)
  ) {
    return "escuela";
  }

  if (
    normTypes.includes("bar") ||
    normTypes.includes("night_club") ||
    normTypes.includes("liquor_store") ||
    /\bbar\b|cantina|\bantro\b|licorer[ií]a|licores|cervecer[ií]a/.test(normName)
  ) {
    return "expendioAlcohol";
  }

  if (
    /chatarr[aí]a|yonque|deshuesadero|taller mec[aá]nico|reciclaje|chatarra/.test(
      normName
    ) ||
    normTypes.includes("car_repair") ||
    normTypes.includes("car_dealer")
  ) {
    return "chatarreraOTaller";
  }

  return "otro";
}

export class GooglePlacesError extends Error {
  constructor(public readonly code:string){super(code);this.name='GooglePlacesError';}
}
function placesFailure(status:unknown){
 return new GooglePlacesError(status==='REQUEST_DENIED'?'AUTH_ERROR':status==='OVER_QUERY_LIMIT'?'QUOTA_ERROR':status==='INVALID_REQUEST'?'INVALID_RESPONSE':'PROVIDER_ERROR');
}
function distanceMeters(a:number,b:number,c:number,d:number){
 const rad=Math.PI/180,x=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;
 return 6371000*2*Math.atan2(Math.sqrt(Math.min(1,x)),Math.sqrt(Math.max(0,1-x)));
}
const safeUrl=(value:unknown)=>{try{const url=new URL(String(value));return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.toString():null;}catch{return null;}};
async function reviewHash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');}
const attributions=(value:unknown)=>Array.isArray(value)?value.filter((v:unknown)=>typeof v==='string').map((html:string)=>({text:html.replace(/<[^>]*>/g,'').trim(),url:safeUrl(/href=["']([^"']+)["']/i.exec(html)?.[1])})):[];

export async function searchPlacesAround(lat:number,lng:number,radiusMeters:number,dependencies:{fetcher?:typeof fetch;wait?:(milliseconds:number)=>Promise<void>}={}):Promise<PlacesAnalysisResult>{
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||!Number.isFinite(radiusMeters)||radiusMeters<=0||radiusMeters>5000)throw new GooglePlacesError('INVALID_QUERY');
 const apiKey=getMapsApiKey()?.trim();if(!apiKey)throw new GooglePlacesError('NOT_CONFIGURED');
 const fetcher=dependencies.fetcher??fetch,wait=dependencies.wait??(milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds)));
 const request=async(url:URL)=>{
  let response:Response;
  try{response=await fetcher(url.toString(),{signal:AbortSignal.timeout(10000),cache:'no-store'});}catch{throw new GooglePlacesError('PROVIDER_ERROR');}
  if(!response.ok)throw new GooglePlacesError(response.status===401||response.status===403?'AUTH_ERROR':response.status===429?'QUOTA_ERROR':'PROVIDER_ERROR');
  try{return await response.json();}catch{throw new GooglePlacesError('INVALID_RESPONSE');}
 };
 const acquisition:NonNullable<PlacesAnalysisResult['acquisition']>={status:'SUCCESS',acquiredAt:new Date().toISOString(),pagesFetched:0,received:0,accepted:0,outsideRadius:0,invalidRecords:0,duplicates:0,detailsFailed:0,resultLimitReached:false,inventoryComplete:false,maximumPlaces:60,maximumReviewsPerPlace:5};
 const result:PlacesAnalysisResult={escuelas:[],expendiosAlcohol:[],chatarrerasOTalleres:[],otros:[],attributions:[],query:{lat,lng,radiusMeters},acquisition};
 const places:any[]=[],seen=new Set<string>();let token:string|undefined;
 for(let page=0;page<3;page++){
  const url=new URL(GOOGLE_PLACES_BASE_URL);url.searchParams.set('key',apiKey);url.searchParams.set('language','es');
  if(token)url.searchParams.set('pagetoken',token);else{url.searchParams.set('location',`${lat},${lng}`);url.searchParams.set('radius',String(radiusMeters));}
  let data:any;
  try{
   // Next-page tokens need activation; retry only this documented condition.
   for(let attempt=0;attempt<3;attempt++){
    if(token)await wait(2000);data=await request(url);
    if(data.status!=='INVALID_REQUEST'||!token)break;
   }
   if(data.status==='ZERO_RESULTS'){acquisition.pagesFetched++;token=undefined;break;}
   if(data.status!=='OK')throw placesFailure(data.status);
   if(!Array.isArray(data.results)||data.results.length>20)throw new GooglePlacesError('INVALID_RESPONSE');
  }catch(error){if(page===0)throw error;acquisition.status='PARTIAL';acquisition.pageFailure=error instanceof GooglePlacesError?error.code:'PROVIDER_ERROR';acquisition.resultLimitReached=true;break;}
  result.attributions?.push(...attributions(data.html_attributions));
  acquisition.pagesFetched++;acquisition.received+=data.results.length;
  for(const place of data.results){
   const location=place?.geometry?.location;
   if(typeof place?.place_id!=='string'||!place.place_id.trim()||typeof place.name!=='string'||!place.name.trim()||!Number.isFinite(location?.lat)||!Number.isFinite(location?.lng)||Math.abs(location.lat)>90||Math.abs(location.lng)>180){acquisition.invalidRecords++;continue;}
   if(seen.has(place.place_id)){acquisition.duplicates++;continue;}seen.add(place.place_id);
   if(distanceMeters(lat,lng,location.lat,location.lng)>radiusMeters){acquisition.outsideRadius++;continue;}
   places.push(place);
  }
  token=typeof data.next_page_token==='string'&&data.next_page_token?data.next_page_token:undefined;
  if(!token)break;
 }
 acquisition.resultLimitReached ||= Boolean(token)||acquisition.received>=60;
 // Bounded concurrency retains every accepted place; details failures never become 'no reviews'.
 const summaries:PlaceSummary[]=[];
 for(let offset=0;offset<places.length;offset+=5){
  const batch=await Promise.all(places.slice(offset,offset+5).map(async(place):Promise<PlaceSummary>=>{
   const mapsUrl=`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:place.name,query_place_id:place.place_id})}`;
   const types=Array.isArray(place.types)?place.types.filter((v:unknown)=>typeof v==='string'):[];
   const summary:PlaceSummary={placeId:place.place_id,nombre:place.name,direccion:place.vicinity??place.formatted_address??'',lat:place.geometry.location.lat,lng:place.geometry.location.lng,types,categoria:classifyPlace(types,place.name),fuente:'GOOGLE_PLACES',businessStatus:place.business_status,rating:typeof place.rating==='number'?place.rating:undefined,userRatingsTotal:typeof place.user_ratings_total==='number'?place.user_ratings_total:undefined,sourceReference:`google-place:${place.place_id}`,googleMapsUrl:mapsUrl,acquiredAt:acquisition.acquiredAt,reviews:[],resenasOsint:[]};
   try{
    const url=new URL(GOOGLE_PLACE_DETAILS_URL);url.search=new URLSearchParams({key:apiKey,place_id:place.place_id,fields:'place_id,reviews,opening_hours,business_status,rating,user_ratings_total,types,url',language:'es',reviews_sort:'newest'}).toString();
    const data=await request(url);
    if(data.status!=='OK')throw placesFailure(data.status);
    if(!data.result||data.result.place_id!==place.place_id||data.result.reviews!==undefined&&!Array.isArray(data.result.reviews))throw new GooglePlacesError('INVALID_RESPONSE');
    const detail=data.result;
    summary.attributions=attributions(data.html_attributions??detail.html_attributions);
    if(detail.opening_hours)summary.openingHours={openNow:detail.opening_hours.open_now,weekdayText:detail.opening_hours.weekday_text};
    if(typeof detail.business_status==='string')summary.businessStatus=detail.business_status;
    if(typeof detail.rating==='number')summary.rating=detail.rating;
    if(typeof detail.user_ratings_total==='number')summary.userRatingsTotal=detail.user_ratings_total;
    summary.googleMapsUrl=safeUrl(detail.url)??mapsUrl;
    const raw=(detail.reviews??[]).filter((review:any)=>typeof review.text==='string'&&review.text.trim());
    const normalized=await Promise.all(raw.slice(0,5).map(async(review:any):Promise<GooglePlaceReviewSummary>=>{
     const digest=await reviewHash(JSON.stringify([place.place_id,review.time??null,review.author_url??null,review.text]));
     const milliseconds=typeof review.time==='number'?review.time*1000:NaN;
     const publishedAt=Number.isFinite(milliseconds)&&Math.abs(milliseconds)<=8640000000000000?new Date(milliseconds).toISOString():null;
     return {reviewId:`google-review:${place.place_id}:${digest}`,placeId:place.place_id,text:review.text.trim(),rating:typeof review.rating==='number'?review.rating:undefined,publishedAt,relativeTimeDescription:typeof review.relative_time_description==='string'?review.relative_time_description:null,sourceReference:`google-place:${place.place_id}:review:${digest}`,sourceUrl:summary.googleMapsUrl,authorName:typeof review.author_name==='string'?review.author_name:null,authorProfileUrl:safeUrl(review.author_url),language:typeof review.language==='string'?review.language:null};
    }));
    summary.reviews=[...new Map(normalized.map(review=>[review.reviewId,review])).values()];
    summary.reviewsStatus=summary.reviews.length?'AVAILABLE':(detail.reviews?.length||summary.userRatingsTotal)?'NO_TEXT_REVIEWS':'NO_REVIEWS';
    summary.resenasOsint=summary.reviews.map(review=>`[${review.rating??'N/D'} | ${review.publishedAt??'Fecha desconocida'}] ${review.text}`);
   }catch(error){summary.reviewsStatus=error instanceof GooglePlacesError&&['AUTH_ERROR','QUOTA_ERROR','INVALID_RESPONSE'].includes(error.code)?error.code as 'AUTH_ERROR'|'QUOTA_ERROR'|'INVALID_RESPONSE':'PROVIDER_ERROR';acquisition.detailsFailed++;}
   return summary;
  }));
  summaries.push(...batch);
 }
 for(const summary of summaries){const category={escuela:result.escuelas,expendioAlcohol:result.expendiosAlcohol,chatarreraOTaller:result.chatarrerasOTalleres,otro:result.otros}[summary.categoria];category.push(summary);}
 acquisition.accepted=summaries.length;
 if(acquisition.detailsFailed||acquisition.invalidRecords)acquisition.status='PARTIAL';
 else if(!summaries.length&&acquisition.status!=='PARTIAL')acquisition.status='EMPTY';
 return result;
}
