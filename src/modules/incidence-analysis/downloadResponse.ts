export function privateDownload(request:Request,file:{content:Buffer;name:string;mime:string}){
 const headers:Record<string,string>={'Content-Type':file.mime,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'private, no-store',Vary:'Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Accept-Ranges':'bytes'};
 const range=request.headers.get('range');
 if(!range){if(file.content.length>3*1024*1024)return new Response(JSON.stringify({error:'DOWNLOAD_RANGE_REQUIRED'}),{status:413,headers:{...headers,'Content-Type':'application/json'}});return new Response(file.content,{headers});}
 const match=/^bytes=(\d+)-(\d+)$/.exec(range),start=match?Number(match[1]):-1,end=match?Math.min(Number(match[2]),file.content.length-1):-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=file.content.length||end<start||end-start+1>2*1024*1024)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+file.content.length}});
 return new Response(file.content.subarray(start,end+1),{status:206,headers:{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+file.content.length,'Content-Length':String(end-start+1)}});
}
