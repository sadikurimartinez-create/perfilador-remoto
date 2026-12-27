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
  authorPhotoUrl?: string | null;
  language?: string | null;
};

export type PlacesAnalysisResult = {
  escuelas: PlaceSummary[];
  expendiosAlcohol: PlaceSummary[];
  chatarrerasOTalleres: PlaceSummary[];
  otros: PlaceSummary[];
  attributions?: Array<{text:string;url:string|null}>;
  query?: {lat:number;lng:number;radiusMeters:number};
  reviewAnalysis?: {status:string;model?:string;themes?:Array<{theme:string;reviewIds:string[];sourceReferences:string[]}>;assessments?:PlaceReviewAssessment[];studyObjective?:{id?:string;version?:number;text:string};contextFingerprint?:string;sourceStates?:Record<string,string>;limitations?:string[];inputReviews?:number;omittedReviews?:number;batchCount?:number;reviewStatus?:string;error?:string};
  acquisition?: {status:'SUCCESS'|'EMPTY'|'PARTIAL';acquiredAt:string;pagesFetched:number;received:number;accepted:number;outsideRadius:number;invalidRecords:number;duplicates:number;detailsFailed:number;resultLimitReached:boolean;inventoryComplete:false;maximumPlaces:20|60;maximumReviewsPerPlace:5;pageFailure?:string;apiVersion?:'PLACES_API_NEW_V1';reviewSelection?:'PROVIDER_RELEVANCE_MAX_5';invalidReviews?:number};
};

export interface PlaceReviewAssessment {
 reviewId:string;placeId:string;relevance:'RELATED'|'NOT_RELATED'|'UNCERTAIN';objectiveConnection:string;crossGap:string|null;evidenceExcerpt?:string|null;objectiveAspect?:string|null;
 relations:Array<{referenceId:string;source:string;relation:'CONTEXTUAL'|'CONTRADICTORY'|'PENDING_CHECK';explanation:string;limitation:string}>;
 temporalStatus:'IN_REQUESTED_WINDOW'|'OUTSIDE_REQUESTED_WINDOW'|'UNDATED'|'WINDOW_NOT_SPECIFIED';reviewStatus:'PENDING_REVIEW';
}

export const GOOGLE_PLACES_NEW_ENDPOINT='https://places.googleapis.com/v1/places:searchNearby';
export function getPlacesApiKey():string|null {
 return [process.env.GOOGLE_PLACES_API_KEY,process.env.GOOGLE_MAPS_API_KEY,process.env.PGP_GOOGLE_SERVER_KEY,process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,process.env.PGP_GOOGLE_BROWSER_KEY].find(v=>v?.trim())?.trim()??null;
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
 constructor(public readonly code:string,public readonly diagnostic?:{httpStatus:number;reason:string|null;service:string|null}){super(code);this.name='GooglePlacesError';}
}
function distanceMeters(a:number,b:number,c:number,d:number){const rad=Math.PI/180,x=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 6371000*2*Math.atan2(Math.sqrt(Math.min(1,x)),Math.sqrt(Math.max(0,1-x)));}
const safeUrl=(value:unknown)=>{try{const u=new URL(String(value));return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.toString():null;}catch{return null;}};
async function reviewHash(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');}
const attributions=(value:unknown)=>Array.isArray(value)?value.filter(v=>typeof v?.provider==='string').map(v=>({text:v.provider,url:safeUrl(v.providerUri)})):[];
export interface PlacesSearchOptions {fetcher?:typeof fetch;wait?:(milliseconds:number)=>Promise<void>;includedTypes?:string[];maxResultCount?:number;includeReviews?:boolean}

/** Native New API: one bounded result page, explicit partial coverage. Existing
 * place/review identity fields remain compatible with previously saved inputs. */
export async function searchPlacesAround(lat:number,lng:number,radiusMeters:number,options:PlacesSearchOptions={}):Promise<PlacesAnalysisResult>{
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||!Number.isFinite(radiusMeters)||radiusMeters<=0||radiusMeters>5000)throw new GooglePlacesError('INVALID_QUERY');
 const maximum=options.maxResultCount??20;
 if(!Number.isInteger(maximum)||maximum<1||maximum>20||options.includedTypes&&(options.includedTypes.length>50||options.includedTypes.some(v=>!/^\w+$/.test(v))))throw new GooglePlacesError('INVALID_QUERY');
 const key=getPlacesApiKey();if(!key)throw new GooglePlacesError('NOT_CONFIGURED');
 const fetcher=options.fetcher??fetch;
 const request=async(url:string,fields:string,body?:unknown)=>{
  let response:Response;
  try{response=await fetcher(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':fields},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000),cache:'no-store'});}catch{throw new GooglePlacesError('PROVIDER_ERROR');}
  let data:any;try{data=await response.json();}catch{throw new GooglePlacesError('INVALID_RESPONSE');}
  if(!response.ok||data?.error){
   const info=data?.error?.details?.find((d:any)=>typeof d?.reason==='string');
   const reason=typeof info?.reason==='string'&&/^[A-Z0-9_]{1,100}$/.test(info.reason)?info.reason:null;
   const service=info?.metadata?.service==='places.googleapis.com'?'places.googleapis.com':null;
   throw new GooglePlacesError([401,403].includes(response.status)||data?.error?.status==='PERMISSION_DENIED'?'AUTH_ERROR':response.status===429||data?.error?.status==='RESOURCE_EXHAUSTED'?'QUOTA_ERROR':response.status===400?'INVALID_QUERY':'PROVIDER_ERROR',{httpStatus:response.status,reason,service});
  }
  if(!data||typeof data!=='object'||Array.isArray(data))throw new GooglePlacesError('INVALID_RESPONSE');
  return data;
 };
 const acquisition:NonNullable<PlacesAnalysisResult['acquisition']>={status:'SUCCESS',acquiredAt:new Date().toISOString(),pagesFetched:0,received:0,accepted:0,outsideRadius:0,invalidRecords:0,duplicates:0,detailsFailed:0,resultLimitReached:false,inventoryComplete:false,maximumPlaces:20,maximumReviewsPerPlace:5,apiVersion:'PLACES_API_NEW_V1',reviewSelection:'PROVIDER_RELEVANCE_MAX_5',invalidReviews:0};
 const result:PlacesAnalysisResult={escuelas:[],expendiosAlcohol:[],chatarrerasOTalleres:[],otros:[],attributions:[],query:{lat,lng,radiusMeters},acquisition};
 const data=await request(GOOGLE_PLACES_NEW_ENDPOINT,'places.id,places.displayName,places.formattedAddress,places.location,places.types,places.businessStatus,places.googleMapsUri,places.attributions',{languageCode:'es',maxResultCount:maximum,rankPreference:'POPULARITY',locationRestriction:{circle:{center:{latitude:lat,longitude:lng},radius:radiusMeters}},...(options.includedTypes?.length?{includedTypes:options.includedTypes}:{})});
 if(data.places===undefined&&Object.keys(data).length===0)data.places=[];
 if(!Array.isArray(data.places)||data.places.length>maximum)throw new GooglePlacesError('INVALID_RESPONSE');
 acquisition.pagesFetched=1;acquisition.received=data.places.length;acquisition.resultLimitReached=data.places.length===maximum;
 const accepted:PlaceSummary[]=[],seen=new Set<string>();
 for(const p of data.places){
  const id=p?.id,name=p?.displayName?.text,lat2=p?.location?.latitude,lng2=p?.location?.longitude;
  if(typeof id!=='string'||!id.trim()||typeof name!=='string'||!name.trim()||!Number.isFinite(lat2)||!Number.isFinite(lng2)||Math.abs(lat2)>90||Math.abs(lng2)>180){acquisition.invalidRecords++;continue;}
  if(seen.has(id)){acquisition.duplicates++;continue;}seen.add(id);
  if(distanceMeters(lat,lng,lat2,lng2)>radiusMeters){acquisition.outsideRadius++;continue;}
  const types=Array.isArray(p.types)?p.types.filter((t:unknown)=>typeof t==='string'):[];
  accepted.push({placeId:id,nombre:name,direccion:typeof p.formattedAddress==='string'?p.formattedAddress:'',lat:lat2,lng:lng2,types,categoria:classifyPlace(types,name),fuente:'GOOGLE_PLACES',businessStatus:p.businessStatus,sourceReference:'google-place:'+id,googleMapsUrl:safeUrl(p.googleMapsUri)??('https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:name,query_place_id:id})),acquiredAt:acquisition.acquiredAt,attributions:attributions(p.attributions),reviews:[],resenasOsint:[]});
 }
 if(options.includeReviews!==false)for(let offset=0;offset<accepted.length;offset+=5){
  await Promise.all(accepted.slice(offset,offset+5).map(async place=>{
   try{
    const detail=await request('https://places.googleapis.com/v1/places/'+encodeURIComponent(place.placeId)+'?languageCode=es','id,regularOpeningHours,businessStatus,rating,userRatingCount,googleMapsUri,reviews,attributions');
    if(detail.id!==place.placeId||detail.reviews!==undefined&&!Array.isArray(detail.reviews))throw new GooglePlacesError('INVALID_RESPONSE');
    if(detail.regularOpeningHours)place.openingHours={openNow:detail.regularOpeningHours.openNow,weekdayText:detail.regularOpeningHours.weekdayDescriptions};
    if(typeof detail.businessStatus==='string')place.businessStatus=detail.businessStatus;
    if(typeof detail.rating==='number')place.rating=detail.rating;
    if(typeof detail.userRatingCount==='number')place.userRatingsTotal=detail.userRatingCount;
    place.googleMapsUrl=safeUrl(detail.googleMapsUri)??place.googleMapsUrl;place.attributions=attributions(detail.attributions);
    let invalid=0;
    for(const r of (detail.reviews??[]).slice(0,5)){
     const text=r?.text?.text,timestamp=typeof r?.publishTime==='string'?Date.parse(r.publishTime):NaN;
     if(typeof text!=='string'||!text.trim()){invalid++;continue;}
     const publishedAt=Number.isFinite(timestamp)?new Date(timestamp).toISOString():null;
     const digest=await reviewHash(JSON.stringify([place.placeId,Number.isFinite(timestamp)?timestamp/1000:null,r.authorAttribution?.uri??null,text]));
     const review:GooglePlaceReviewSummary={reviewId:`google-review:${place.placeId}:${digest}`,placeId:place.placeId,text:text.trim(),rating:typeof r.rating==='number'?r.rating:undefined,publishedAt,relativeTimeDescription:typeof r.relativePublishTimeDescription==='string'?r.relativePublishTimeDescription:null,sourceReference:`google-place:${place.placeId}:review:${digest}`,sourceUrl:safeUrl(r.googleMapsUri)??place.googleMapsUrl,authorName:typeof r.authorAttribution?.displayName==='string'?r.authorAttribution.displayName:null,authorProfileUrl:safeUrl(r.authorAttribution?.uri),authorPhotoUrl:safeUrl(r.authorAttribution?.photoUri),language:typeof r.text?.languageCode==='string'?r.text.languageCode:null};
     if(!place.reviews!.some(v=>v.reviewId===review.reviewId))place.reviews!.push(review);
    }
    acquisition.invalidReviews!+=invalid;
    place.reviewsStatus=invalid?'INVALID_RESPONSE':place.reviews!.length?'AVAILABLE':(detail.reviews?.length||place.userRatingsTotal)?'NO_TEXT_REVIEWS':'NO_REVIEWS';
    place.resenasOsint=place.reviews!.map(r=>`[${r.rating??'N/D'} | ${r.publishedAt??'Fecha desconocida'}] ${r.text}`);
   }catch(error){place.reviewsStatus=error instanceof GooglePlacesError&&['AUTH_ERROR','QUOTA_ERROR','INVALID_RESPONSE'].includes(error.code)?error.code as 'AUTH_ERROR'|'QUOTA_ERROR'|'INVALID_RESPONSE':'PROVIDER_ERROR';acquisition.detailsFailed++;}
  }));
 }
 for(const place of accepted){const target={escuela:result.escuelas,expendioAlcohol:result.expendiosAlcohol,chatarreraOTaller:result.chatarrerasOTalleres,otro:result.otros}[place.categoria];target.push(place);}
 acquisition.accepted=accepted.length;
 acquisition.status=acquisition.detailsFailed||acquisition.invalidRecords||acquisition.invalidReviews||acquisition.resultLimitReached?'PARTIAL':accepted.length?'SUCCESS':'EMPTY';
 return result;
}
