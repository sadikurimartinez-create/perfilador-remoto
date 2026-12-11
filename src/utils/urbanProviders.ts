import axios from 'axios';
import { ExternalProviderError, classifyExternalFailure, invalidProviderResponse } from './externalProviderError';

const GOOGLE_KEY =
  process.env.GOOGLE_MAPS_API_KEY || process.env.PGP_GOOGLE_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.PGP_GOOGLE_BROWSER_KEY || "";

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

export const searchGooglePlaces =
  async (
    lat: number,
    lng: number
  ) => {

    if (!GOOGLE_KEY) {
      console.warn("GOOGLE_KEY no configurada. Omitiendo búsqueda en Google Places.");
      return [];
    }

    try {

      const types = [

        'bar',
        'night_club',
        'casino',
        'liquor_store',
        'hotel',
        'motel',
        'gas_station',

      ];

      const results: any[] = [];

      for (const type of types) {

        const response =
          await axios.get(
            'https://maps.googleapis.com/maps/api/place/nearbysearch/json',
            {
              params: {
                location:
                  `${lat},${lng}`,
                radius: 500,
                type,
                key: GOOGLE_KEY,
              },
            }
          );

        const providerStatus = response.data?.status;
        if (providerStatus === "REQUEST_DENIED") {
          throw new ExternalProviderError({ reason: "AUTH_FAILED", technicalCode: "GOOGLE_PLACES_REQUEST_DENIED" });
        }
        if (providerStatus === "OVER_QUERY_LIMIT") {
          throw new ExternalProviderError({ reason: "RATE_LIMITED", technicalCode: "GOOGLE_PLACES_OVER_QUERY_LIMIT" });
        }
        if (providerStatus === "INVALID_REQUEST") {
          throw new ExternalProviderError({ reason: "INVALID_REQUEST", technicalCode: "GOOGLE_PLACES_INVALID_REQUEST" });
        }
        if (providerStatus !== "OK" && providerStatus !== "ZERO_RESULTS") throw invalidProviderResponse();
        const places = response.data?.results;
        if (places != null && !Array.isArray(places)) throw invalidProviderResponse();

        results.push(...(places ?? []));

      }

      return results;

    } catch (error) {
      console.error("[Google Places] Provider request failed.");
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
