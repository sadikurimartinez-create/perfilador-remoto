import {probeGoogleGeocoding} from '../src/lib/googleGeocodingHealth';
const probe = (body: unknown, status = 200) => probeGoogleGeocoding(21.88, -102.29, 'PRIVATE_KEY', jest.fn(async () => new Response(JSON.stringify(body), {status})) as typeof fetch);
test.each(['REQUEST_DENIED', 'OVER_QUERY_LIMIT', 'OVER_DAILY_LIMIT', 'INVALID_REQUEST', 'UNKNOWN_ERROR'])('HTTP 200 %s is not a healthy service', async status => {
  expect(await probe({status, error_message: 'PRIVATE_KEY private billing resource'})).toEqual({available: false, code: `GEOCODING_${status}`});
});
test('observed results and a valid zero-results response establish availability', async () => {
  expect((await probe({status:'OK',results:[{formatted_address:'Public location'}]})).available).toBe(true);
  expect((await probe({status:'ZERO_RESULTS',results:[]})).available).toBe(true);
});
test.each([{}, {status:'OK'}, {status:'OK',results:[]}, {status:'ZERO_RESULTS',results:[{}]}])('malformed shape fails closed %#', async body => {
  expect(await probe(body)).toEqual({available:false,code:'GEOCODING_INVALID_RESPONSE'});
});
test('HTTP and transport failures are sanitized', async () => {
  expect(await probe({error:'PRIVATE_KEY'},403)).toEqual({available:false,code:'GEOCODING_HTTP_403'});
  expect(await probeGoogleGeocoding(21,-102,'PRIVATE_KEY',jest.fn(async()=>{throw Error('PRIVATE_KEY')}) as typeof fetch)).toEqual({available:false,code:'GEOCODING_UNAVAILABLE'});
});
