/** Geocoding can return HTTP 200 with an API-level denial. Never expose its URL,
 * API key or raw provider message through the public health endpoint. */
export async function probeGoogleGeocoding(lat: number, lng: number, key: string, fetcher: typeof fetch = fetch) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('latlng', `${lat},${lng}`);
  url.searchParams.set('key', key);
  try {
    const response = await fetcher(url, {signal: AbortSignal.timeout(10000), cache: 'no-store'});
    if (!response.ok) return {available: false, code: `GEOCODING_HTTP_${response.status}`};
    const body = await response.json();
    if (body?.status === 'OK' && Array.isArray(body.results) && body.results.length > 0)
      return {available: true, code: 'GEOCODING_OK'};
    if (body?.status === 'ZERO_RESULTS' && Array.isArray(body.results) && body.results.length === 0)
      return {available: true, code: 'GEOCODING_ZERO_RESULTS'};
    const known = ['REQUEST_DENIED', 'OVER_QUERY_LIMIT', 'OVER_DAILY_LIMIT', 'INVALID_REQUEST', 'UNKNOWN_ERROR'];
    return {available: false, code: known.includes(body?.status) ? `GEOCODING_${body.status}` : 'GEOCODING_INVALID_RESPONSE'};
  } catch {
    return {available: false, code: 'GEOCODING_UNAVAILABLE'};
  }
}
