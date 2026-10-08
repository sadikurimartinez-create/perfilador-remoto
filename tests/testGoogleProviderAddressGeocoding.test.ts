jest.mock('../src/lib/googlePlaces',()=>({searchPlacesAround:jest.fn()}));
jest.mock('../src/lib/googleVision',()=>({analyzeBrokenWindowsWithVision:jest.fn()}));
jest.mock('../src/utils/socialProviders',()=>({analyzeStreetViewWithGemini:jest.fn()}));
jest.mock('@google-cloud/vertexai',()=>({VertexAI:jest.fn()}));
jest.mock('../src/lib/geminiEnv',()=>({}));
jest.mock('../src/lib/providers/geoNormalizer',()=>({GeoDataNormalizerEngine:{
  normalize:jest.fn((_provider,_action,data)=>({data,confidence:{score:100}})),getProvenance:jest.fn(()=>({}))}}));
import {GoogleProvider,type GoogleAddressInput} from '../src/lib/providers/googleProvider';
const input: GoogleAddressInput={municipality:'Municipio Ficticio',neighborhood:'Colonia Sintética',street:'Calle de Prueba',exteriorNumber:'123'};
const allowed={externalRequestAuthorized:true};
const fixture=()=>({place_id:'synthetic-place',formatted_address:'Respuesta exclusivamente ficticia',types:['street_address'],
  geometry:{location:{lat:21.5,lng:-102.1},location_type:'ROOFTOP'},address_components:[
    {long_name:'123',short_name:'123',types:['street_number']},
    {long_name:'Calle de Prueba',short_name:'Calle de Prueba',types:['route']},
    {long_name:'Colonia Sintética',short_name:'Colonia Sintética',types:['neighborhood']},
    {long_name:'Municipio Ficticio',short_name:'Municipio Ficticio',types:['locality']},
    {long_name:'México',short_name:'MX',types:['country']},
  ]});
const originalFetch=global.fetch;
const originalKey=process.env.GOOGLE_MAPS_API_KEY,originalEnabled=process.env.ENABLE_GOOGLE;
let request:jest.Mock,log:jest.SpyInstance,errorLog:jest.SpyInstance;
beforeEach(()=>{
  process.env.GOOGLE_MAPS_API_KEY='synthetic-server-key';delete process.env.ENABLE_GOOGLE;
  request=jest.fn(async()=>({ok:true,json:async()=>({status:'OK',results:[fixture()]})}));global.fetch=request as any;
  log=jest.spyOn(console,'log').mockImplementation(()=>{});errorLog=jest.spyOn(console,'error').mockImplementation(()=>{});
});
afterEach(()=>{global.fetch=originalFetch;
  if(originalKey===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=originalKey;
  if(originalEnabled===undefined)delete process.env.ENABLE_GOOGLE;else process.env.ENABLE_GOOGLE=originalEnabled;
  jest.restoreAllMocks();});
const respond=(results:any[],status='OK')=>request.mockResolvedValue({ok:true,json:async()=>({status,results})});
test('normalizes spacing/NFC, uses address in Mexico and preserves exact candidate without approving it',async()=>{
  const result=await new GoogleProvider().geocodeAddress({...input,street:'  Calle   de Prueba  '},allowed);
  expect(result.status).toBe('EXACT');if(result.status==='ERROR')throw new Error('Unexpected fixture failure');
  expect(result.requiresHumanReview).toBe(true);expect(result.candidates[0]).toMatchObject({latitude:21.5,longitude:-102.1,
    precision:'ROOFTOP',partialMatch:false,matchType:'EXACT',placeId:'synthetic-place'});
  expect(result.candidates[0].addressComponents).toHaveLength(5);
  const url=new URL(request.mock.calls[0][0]);expect(url.searchParams.get('address')).toBe('Calle de Prueba 123, Colonia Sintética, Municipio Ficticio, México');
  expect(url.searchParams.get('components')).toBe('country:MX');expect(url.searchParams.has('latlng')).toBe(false);
  expect([...url.searchParams.keys()].sort()).toEqual(['address','components','key','language','region']);
  expect(request.mock.calls[0][1]).toMatchObject({cache:'no-store',redirect:'error'});
  expect(log).not.toHaveBeenCalled();expect(errorLog).not.toHaveBeenCalled();
});
test.each(['RANGE_INTERPOLATED','GEOMETRIC_CENTER','APPROXIMATE','UNKNOWN'])('%s is never exact',async precision=>{
  const candidate=fixture();candidate.geometry.location_type=precision;respond([candidate]);
  const result=await new GoogleProvider().geocodeAddress(input,allowed);expect(result.status).toBe('APPROXIMATE');
});
test('partial rooftop match and contradictory components are approximate',async()=>{
  respond([{...fixture(),partial_match:true}]);expect((await new GoogleProvider().geocodeAddress(input,allowed)).status).toBe('APPROXIMATE');
  const candidate=fixture();candidate.address_components[0].long_name='999';respond([candidate]);
  expect((await new GoogleProvider().geocodeAddress(input,allowed)).status).toBe('APPROXIMATE');
});
test('preserves all alternatives, their order and individual precision; selects none',async()=>{
  const second=fixture();second.place_id='synthetic-second';second.geometry.location_type='GEOMETRIC_CENTER';respond([fixture(),second]);
  const result=await new GoogleProvider().geocodeAddress(input,allowed);expect(result.status).toBe('AMBIGUOUS');
  expect(result.candidates.map(c=>c.placeId)).toEqual(['synthetic-place','synthetic-second']);
});
test('ZERO_RESULTS returns no fabricated coordinates',async()=>{
  respond([],'ZERO_RESULTS');expect(await new GoogleProvider().geocodeAddress(input,allowed)).toEqual({status:'NOT_FOUND',candidates:[],requiresHumanReview:true});
});
test.each(['REQUEST_DENIED','OVER_QUERY_LIMIT','UNKNOWN_ERROR'])('sanitizes %s without logs or upstream messages',async status=>{
  request.mockResolvedValue({ok:true,json:async()=>({status,error_message:'synthetic-server-key '+input.street})});
  const result=await new GoogleProvider().geocodeAddress(input,allowed);
  expect(result).toEqual({status:'ERROR',code:'PROVIDER_UNAVAILABLE',candidates:[]});
  expect(log).not.toHaveBeenCalled();expect(errorLog).not.toHaveBeenCalled();
});
test('sanitizes network/HTTP/JSON failures and never returns request URL or credential',async()=>{
  for(const response of [()=>Promise.reject(new Error('synthetic-server-key '+input.street)),
    async()=>({ok:false}),async()=>({ok:true,json:async()=>{throw new Error(input.street);}})]){
    request.mockImplementation(response);const result=await new GoogleProvider().geocodeAddress(input,allowed);
    expect(result).toEqual({status:'ERROR',code:'PROVIDER_UNAVAILABLE',candidates:[]});
  }
  expect(log).not.toHaveBeenCalled();expect(errorLog).not.toHaveBeenCalled();
});
test.each([NaN,Infinity,91,'21.5',null])('rejects invalid provider latitude %s',async latitude=>{
  const candidate=fixture();(candidate.geometry.location as any).lat=latitude;respond([candidate]);
  expect(await new GoogleProvider().geocodeAddress(input,allowed)).toEqual({status:'ERROR',code:'INVALID_PROVIDER_RESPONSE',candidates:[]});
});
test('rejects malformed and extra personal fields before any request',async()=>{
  for(const value of [{...input,municipality:''},{...input,street:'line\nbreak'},{...input,memberName:'Fictitious Person'},null]){
    expect((await new GoogleProvider().geocodeAddress(value as any,allowed)).status).toBe('ERROR');
  }
  expect(request).not.toHaveBeenCalled();
});
test('requires explicit server caller acknowledgement and server credential',async()=>{
  expect(await new GoogleProvider().geocodeAddress(input,{externalRequestAuthorized:false})).toMatchObject({code:'EXTERNAL_REQUEST_NOT_AUTHORIZED'});
  delete process.env.GOOGLE_MAPS_API_KEY;
  expect(await new GoogleProvider().geocodeAddress(input,allowed)).toMatchObject({code:'NOT_CONFIGURED'});
  expect(request).not.toHaveBeenCalled();
});
test('inverse operation retains latlng query and existing normalized response contract',async()=>{
  const result=await new GoogleProvider().fetchData({action:'geocoding',lat:21.5,lng:-102.1});
  expect(result.status).toBe('ok');const url=new URL(request.mock.calls[0][0]);
  expect(url.searchParams.get('latlng')).toBe('21.5,-102.1');expect(url.searchParams.has('address')).toBe(false);
  expect(result.payload.data).toEqual({formatted_address:'Respuesta exclusivamente ficticia',place_id:'synthetic-place',types:['street_address']});
});
