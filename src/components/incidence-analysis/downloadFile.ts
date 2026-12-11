export async function downloadAnalysisFile(url:string,name:string){
 const parts:Blob[]=[];let offset=0,total=0;
 do{
  const response=await fetch(url,{cache:'no-store',headers:{Range:'bytes='+offset+'-'+(offset+2*1024*1024-1)}});
  if(!response.ok)throw Error(response.status===401?'La sesión terminó. Inicia sesión para descargar el archivo.':'No se pudo recuperar el archivo completo.');
  const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')||'');
  if(response.status===200&&offset===0){parts.push(await response.blob());break;}
  if(response.status!==206||!range||Number(range[1])!==offset||Number(range[2])<offset||Number(range[3])<1||Number(range[3])>40*1024*1024)throw Error('La descarga no pasó la revisión de integridad.');
  if(total&&total!==Number(range[3]))throw Error('El archivo cambió durante la descarga.');
  total=Number(range[3]);const blob=await response.blob();if(blob.size!==Number(range[2])-offset+1)throw Error('Se recibió un fragmento incompleto.');
  parts.push(blob);offset=Number(range[2])+1;
 }while(offset<total);
 const objectUrl=URL.createObjectURL(new Blob(parts)),anchor=document.createElement('a');anchor.href=objectUrl;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
}
