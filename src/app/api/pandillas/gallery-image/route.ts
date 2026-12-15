import {NextResponse} from 'next/server';import {cookies} from 'next/headers';import {createGangGalleryService} from '@/services/pandillasGangGalleryService';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){
 const headers:Record<string,string>={'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox allow-downloads"};
 try{
  const token=(await cookies()).get('ceipol_session')?.value;
  if(!token)return NextResponse.json({error:'GALLERY_UNAUTHENTICATED'},{status:401,headers});
  const q=new URL(request.url).searchParams;
  if(!['gangId,id','download,gangId,id'].includes([...q.keys()].sort().join())||q.has('download')&&q.get('download')!=='1')throw Error();
  const result=await createGangGalleryService().image(token,q.get('gangId')!,q.get('id')!);
  const download=q.get('download')==='1'||result.mime==='application/octet-stream';
  const name=result.name.replace(/[\r\n\u0000-\u001f\u007f]/g,'').slice(0,180)||'archivo';
  headers['Content-Type']=download?'application/octet-stream':result.mime;
  headers['Content-Disposition']=`${download?'attachment':'inline'}; filename="${name.replace(/[^A-Za-z0-9._ -]/g,'_')}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`;
  headers['Accept-Ranges']='bytes';
  let start=0,end=result.bytes.length-1,status=200;
  const range=request.headers.get('range');
  if(range&&!download){
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);
   if(match&&(match[1]||match[2])){
    if(!match[1]){start=Math.max(0,result.bytes.length-Number(match[2]));if(Number(match[2])===0)start=NaN;}
    else {start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}
   }else start=NaN;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=result.bytes.length)return new Response(null,{status:416,headers:{...headers,'Content-Range':`bytes */${result.bytes.length}`}});
   status=206;headers['Content-Range']=`bytes ${start}-${end}/${result.bytes.length}`;
  }
  const bytes=result.bytes.subarray(start,end+1);headers['Content-Length']=String(bytes.length);
  return new Response(new Uint8Array(bytes),{status,headers});
 }catch(error){
  // Storage billing outages are temporary infrastructure failures, not missing images.
  // Log only a bounded reason; never storage paths, credentials or file contents.
  if(error instanceof Error&&Number((error as Error&{code?:unknown}).code)===403&&/billing account.*disabled.*delinquent/i.test(error.message)){
   console.error('PANDILLAS_GALLERY_STORAGE_UNAVAILABLE',{reason:'BILLING_DISABLED'});
   return NextResponse.json({error:'GALLERY_STORAGE_UNAVAILABLE'},{status:503,headers});
  }
  return NextResponse.json({error:'GALLERY_IMAGE_UNAVAILABLE'},{status:404,headers});
 }
}
