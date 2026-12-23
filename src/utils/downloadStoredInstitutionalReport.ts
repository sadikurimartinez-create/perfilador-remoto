export function storedInstitutionalReportDownloadUrl(projectId:string,packageId:string,format:'PDF'|'WORD'|'ZIP',product?:'EXECUTIVE'|'TECHNICAL'){
 return '/api/institutional/reports/download?'+new URLSearchParams({projectId,packageId,format,...(product?{product}:{})}).toString();
}
export async function downloadStoredInstitutionalReport(projectId:string,packageId:string,format:'PDF'|'WORD',product?:'EXECUTIVE'|'TECHNICAL'){
 const response=await fetch('/api/institutional/reports/download',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({projectId,packageId,format,...(product?{product}:{})}),signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error(response.status===401?'Tu sesión terminó. Inicia sesión para descargar el informe.':'No fue posible obtener el archivo. Vuelve a pulsar el formato que deseas descargar.');
 const result=await response.json();const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='storage.googleapis.com'||result.format!==format)throw Error('Respuesta de descarga no válida.');
 // Native same-origin navigation avoids synthetic cross-origin download clicks after an async generation.
 window.location.assign(storedInstitutionalReportDownloadUrl(projectId,packageId,format,product));
}
