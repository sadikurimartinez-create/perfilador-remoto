import {searchPlacesAround,GooglePlacesError} from '../src/lib/googlePlaces';
const before=process.env.GOOGLE_MAPS_API_KEY;
beforeAll(()=>{process.env.GOOGLE_MAPS_API_KEY='SYNTHETIC_ONLY_KEY';});afterAll(()=>{if(before===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=before;});
const place=(id='place-1',lat=21.88)=>({id,displayName:{text:'Negocio de prueba'},formattedAddress:'Domicilio sintético',location:{latitude:lat,longitude:-102.29},types:['store'],googleMapsUri:'https://maps.google.com/?cid=1'});
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
test('New POST preserves location, native comments, publication seconds and author/source links',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response({places:[place()]})).mockResolvedValueOnce(response({id:'place-1',rating:4.5,userRatingCount:10,reviews:[{text:{text:'Falta iluminación al salir.',languageCode:'es'},publishTime:'2026-12-20T03:12:45Z',authorAttribution:{displayName:'Autor sintético',uri:'https://maps.google.com/contrib/1',photoUri:'https://example.test/avatar.png'},googleMapsUri:'https://maps.google.com/review/1',rating:4}],attributions:[{provider:'Proveedor sintético',providerUri:'https://example.test'}]}));
 const result=await searchPlacesAround(21.88,-102.29,500,{fetcher});
 expect(fetcher.mock.calls[0][0]).toBe('https://places.googleapis.com/v1/places:searchNearby');
 expect(fetcher.mock.calls[0][1]).toMatchObject({method:'POST',headers:{'X-Goog-Api-Key':'SYNTHETIC_ONLY_KEY'}});
 expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({maxResultCount:20,locationRestriction:{circle:{radius:500,center:{latitude:21.88,longitude:-102.29}}}});
 expect(fetcher.mock.calls[0][1].headers['X-Goog-FieldMask']).not.toContain('*');
 expect(result.otros[0]).toMatchObject({placeId:'place-1',lat:21.88,lng:-102.29,reviewsStatus:'AVAILABLE',reviews:[{text:'Falta iluminación al salir.',publishedAt:'2026-12-20T03:12:45.000Z',sourceUrl:'https://maps.google.com/review/1',authorName:'Autor sintético',authorProfileUrl:'https://maps.google.com/contrib/1'}]});
 expect(result.acquisition).toMatchObject({apiVersion:'PLACES_API_NEW_V1',maximumPlaces:20,reviewSelection:'PROVIDER_RELEVANCE_MAX_5',inventoryComplete:false});
 expect(JSON.stringify(result)).not.toContain('SYNTHETIC_ONLY_KEY');
});
test('an actual empty New response is EMPTY, malformed response is not empty',async()=>{
 expect((await searchPlacesAround(21.88,-102.29,500,{fetcher:jest.fn(async()=>response({}))})).acquisition?.status).toBe('EMPTY');
 await expect(searchPlacesAround(21.88,-102.29,500,{fetcher:jest.fn(async()=>response({message:'not a place response'}))})).rejects.toThrow('INVALID_RESPONSE');
});
test.each([[403,'AUTH_ERROR'],[429,'QUOTA_ERROR'],[503,'PROVIDER_ERROR']])('HTTP %s stays %s without exposing provider messages or keys',async(status,code)=>{
 try{await searchPlacesAround(21.88,-102.29,500,{fetcher:jest.fn(async()=>response({error:{message:'SYNTHETIC_ONLY_KEY',details:[{reason:'API_KEY_SERVICE_BLOCKED',metadata:{service:'places.googleapis.com'}}]}},status as number))});throw Error('EXPECTED_FAILURE');}catch(error){expect(error).toBeInstanceOf(GooglePlacesError);expect(error).toMatchObject({code,diagnostic:{httpStatus:status,reason:'API_KEY_SERVICE_BLOCKED'}});expect(JSON.stringify(error)).not.toContain('SYNTHETIC_ONLY_KEY');}
});
test('a denied detail request keeps the business and marks reviews unavailable, never no-reviews',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response({places:[place()]})).mockResolvedValueOnce(response({error:{status:'PERMISSION_DENIED'}},403));
 const r=await searchPlacesAround(21.88,-102.29,500,{fetcher});expect(r.otros[0].reviewsStatus).toBe('AUTH_ERROR');expect(r.acquisition).toMatchObject({status:'PARTIAL',accepted:1,detailsFailed:1});
});
test('duplicates and outside-circle records remain counted; hitting the native limit marks partial coverage',async()=>{
 const fetcher=jest.fn().mockResolvedValueOnce(response({places:[place(),place(),place('outside',22.88)]}));
 const r=await searchPlacesAround(21.88,-102.29,500,{fetcher,maxResultCount:3,includeReviews:false});expect(r.acquisition).toMatchObject({status:'PARTIAL',received:3,accepted:1,duplicates:1,outsideRadius:1,resultLimitReached:true});expect(fetcher).toHaveBeenCalledTimes(1);
});
