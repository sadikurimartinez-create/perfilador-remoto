import axios from 'axios';
import { ExternalProviderError, classifyExternalFailure, invalidProviderResponse } from './externalProviderError';

import {searchPlacesAround,GooglePlacesError} from '@/lib/googlePlaces';
import {analyzePlacesReviews,type PlacesStudyCriteria} from '@/lib/placesReviewAnalysis';

const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const ALTERNATE_OVERPASS_URL = 'https://overpass.private.coffee/api/interpreter';

export function getOverpassEndpoints(): [string, string] {
  const configured = process.env.PGP_OVERPASS_URL ||
    process.env.PGP_OVERPASS_API_URL ||
    process.env.NEXT_PUBLIC_OVERPASS_API_URL;
  const primary = configured || DEFAULT_OVERPASS_URL;
  const alternate = primary === DEFAULT_OVERPASS_URL ? ALTERNATE_OVERPASS_URL : DEFAULT_OVERPASS_URL;
  return [primary, alternate];
}

export function getOverpassSourceReference(): string {
  try {
    const parsed = new URL(getOverpassEndpoints()[0]);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return DEFAULT_OVERPASS_URL;
  }
}

/** Share the native New connector and retain every returned review. These are
 * user opinions, not measured activity or institutional criminal findings. */
export const searchGooglePlaces=async(lat:number,lng:number,radiusMeters=500,criteria?:PlacesStudyCriteria|null,checkpoint?:()=>Promise<void>)=>{
 try{
  const data=await searchPlacesAround(lat,lng,radiusMeters);
  if(criteria!==undefined)data.reviewAnalysis=await analyzePlacesReviews(data,undefined,checkpoint,criteria??undefined);
  const rows=[...data.escuelas,...data.expendiosAlcohol,...data.chatarrerasOTalleres,...data.otros].map(p=>({place_id:p.placeId,name:p.nombre,vicinity:p.direccion,geometry:{location:{lat:p.lat,lng:p.lng}},types:p.types,business_status:p.businessStatus,rating:p.rating,user_ratings_total:p.userRatingsTotal,sourceReference:p.sourceReference,sourceUrl:p.googleMapsUrl,acquiredAt:p.acquiredAt,reviews:p.reviews,reviewsStatus:p.reviewsStatus,resenasOsint:p.resenasOsint,attributions:p.attributions,reviewRole:'UNVERIFIED_USER_GENERATED_CONTEXT'}));
  return Object.assign(rows,{acquisition:data.acquisition,reviewAnalysis:data.reviewAnalysis});
 }catch(error){
  if(error instanceof GooglePlacesError){const reason=error.code==='AUTH_ERROR'?'AUTH_FAILED':error.code==='QUOTA_ERROR'?'RATE_LIMITED':error.code==='INVALID_QUERY'?'INVALID_REQUEST':error.code==='INVALID_RESPONSE'?'INVALID_RESPONSE':'PROVIDER_UNAVAILABLE';throw new ExternalProviderError({reason,technicalCode:'GOOGLE_PLACES_NEW_'+error.code,httpStatus:error.diagnostic?.httpStatus});}
  throw classifyExternalFailure(error);
 }
};

export const searchOverpass =
  async (
    lat: number,
    lng: number,
    radiusMeters: number = 500
  ) => {
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||
      !Number.isFinite(radiusMeters)||radiusMeters<1||radiusMeters>5000)throw new ExternalProviderError({reason:'INVALID_REQUEST',technicalCode:'OVERPASS_INVALID_AREA'});

    const query = `[out:json][timeout:12];
(
  node[amenity](around:${radiusMeters},${lat},${lng});
  way[amenity](around:${radiusMeters},${lat},${lng});
  relation[amenity](around:${radiusMeters},${lat},${lng});
    );
out center;`;
    const body = new URLSearchParams({ data: query }).toString();
    const endpoints = getOverpassEndpoints();

    for (let index = 0; index < endpoints.length; index += 1) {
      try {
        const response = await axios.post(endpoints[index], body, {
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'User-Agent': 'PERFILADOR-REMOTO-SSPE-CEIPOL/1.0',
          },
          timeout: 15_000,
        });
        if(response.data?.remark)throw new ExternalProviderError({reason:'PROVIDER_UNAVAILABLE',technicalCode:'OVERPASS_QUERY_INCOMPLETE'});
        if (!Array.isArray(response.data?.elements)) throw invalidProviderResponse();
        return response.data.elements;
      } catch (error) {
        const classified = classifyExternalFailure(error);
        const retryable = ["RATE_LIMITED", "PROVIDER_UNAVAILABLE", "NETWORK_ERROR", "TLS_CERTIFICATE_ERROR", "TIMEOUT"]
          .includes(classified.failure.reason);
        const hasAlternate = index === 0 && endpoints.length > 1;
        if (retryable && hasAlternate) {
          console.warn(`[Overpass] Primary endpoint failed (${classified.failure.reason}); trying one alternate endpoint.`);
          continue;
        }
        console.error(`[Overpass] Provider request failed (${classified.failure.reason}).`);
        throw classified;
      }
    }
    throw new ExternalProviderError({
      reason: "PROVIDER_UNAVAILABLE",
      technicalCode: "OVERPASS_ENDPOINTS_UNAVAILABLE",
    });
  };
