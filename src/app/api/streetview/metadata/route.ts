import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params=new URL(request.url).searchParams;
  const lat=Number(params.get('lat')),lng=Number(params.get('lng'));
  if (!params.get('lat')?.trim() || !params.get('lng')?.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180) {
    return NextResponse.json({status:'INVALID_REQUEST'},{status:400});
  }
  const key=process.env.GOOGLE_MAPS_API_KEY?.trim();
  if(!key)return NextResponse.json({status:'NOT_CONFIGURED'},{status:503});
  const url=new URL('https://maps.googleapis.com/maps/api/streetview/metadata');
  url.search=new URLSearchParams({location:`${lat},${lng}`,source:'outdoor',radius:'50',key}).toString();
  try {
    const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
    if(!response.ok)return NextResponse.json({status:'UPSTREAM_HTTP_ERROR'},{status:502});
    const data=await response.json();
    if(data.status==='ZERO_RESULTS')return NextResponse.json({status:'ZERO_RESULTS'});
    if(data.status!=='OK')return NextResponse.json({status:['REQUEST_DENIED','OVER_QUERY_LIMIT','INVALID_REQUEST'].includes(data.status)?data.status:'UPSTREAM_INVALID_RESPONSE'},{status:502});
    if(typeof data.pano_id!=='string'||!Number.isFinite(data.location?.lat)||!Number.isFinite(data.location?.lng))return NextResponse.json({status:'UPSTREAM_INVALID_RESPONSE'},{status:502});
    return NextResponse.json({status:'OK',pano_id:data.pano_id,location:{lat:data.location.lat,lng:data.location.lng},date:typeof data.date==='string'?data.date:null,copyright:typeof data.copyright==='string'?data.copyright:null});
  }catch{return NextResponse.json({status:'UPSTREAM_UNAVAILABLE'},{status:502});}
}
