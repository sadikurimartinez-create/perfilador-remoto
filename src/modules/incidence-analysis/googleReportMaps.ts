import 'server-only';
import {ensureMiningFonts} from './reportFonts';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {signGoogleMapsUrl} from '@/lib/googleMapsUrlSigning';
import {fetchSignedGoogleMapsImage} from '@/lib/googleMapsImageTransport';
import {readBoundedImageResponse} from '@/lib/boundedImageResponse';
import {filteredSources,spatialConcentration} from './mining';
import {AnalysisError} from './model';
import type {ExecutionSpec,GeneratedArtifact,PreparedAnalysis,SourceSnapshot} from './executionTypes';
const world=(lat:number,lng:number)=>{const sin=Math.sin(lat*Math.PI/180);return {x:(lng+180)/360*256,y:(0.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*256};};
const inverse=(x:number,y:number)=>({lng:x/256*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y/256)))*180/Math.PI});
export function miningMapViewport(source:SourceSnapshot,cellMeters:number){
 const rows=source.rows.filter(r=>r.lat!==null&&r.lng!==null&&Number.isFinite(r.lat)&&Number.isFinite(r.lng)&&Math.abs(r.lat)<=80&&Math.abs(r.lng)<=180);
 if(!rows.length)throw new AnalysisError('MAP_COORDINATES_REQUIRED',409);
 const points=rows.map(r=>world(r.lat!,r.lng!));let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(const p of points){xmin=Math.min(xmin,p.x);xmax=Math.max(xmax,p.x);ymin=Math.min(ymin,p.y);ymax=Math.max(ymax,p.y);}
 const latitude=rows.reduce((s,r)=>s+r.lat!,0)/rows.length,pad=cellMeters/(40075016.686*Math.cos(latitude*Math.PI/180))*256;
 const dx=Math.max(xmax-xmin+pad*2,0.0001),dy=Math.max(ymax-ymin+pad*2,0.0001);
 const zoom=Math.max(1,Math.min(16,Math.floor(Math.log2(Math.min(544/dx,304/dy))))),center=inverse((xmin+xmax)/2,(ymin+ymax)/2);
 return {center,zoom,rows,project:(lat:number,lng:number)=>{const p=world(lat,lng),c=world(center.lat,center.lng),scale=2**zoom*2;return {x:640+(p.x-c.x)*scale,y:400+(p.y-c.y)*scale};}};
}
type MapDependencies={key?:string;sign?:(url:URL)=>URL;fetchImage?:(url:URL,signal:AbortSignal)=>Promise<Response>;allowGridFallback?:boolean};
export async function prepareGoogleMiningMaps(prepared:PreparedAnalysis,spec:ExecutionSpec,artifacts:GeneratedArtifact[],deps:MapDependencies={}):Promise<GeneratedArtifact[]>{
 ensureMiningFonts();
 const sources=filteredSources(prepared,spec),bases=new Map<string,ReturnType<typeof loadImage>>(),out=[...artifacts];let index=0;
 const mapBudget=AbortSignal.timeout(30000);
 for(const product of spec.products)for(const id of product.sourceIds){const key='visual-'+(++index);if(!['heatmap','points','areas'].includes(product.kind))continue;
  const source=sources.find(s=>s.id===id);if(!source)throw new AnalysisError('AI_SPEC_INVALID',409);
  const found=out.findIndex(a=>a.key===key);if(found<0)throw new AnalysisError('PRODUCT_INTEGRITY_FAILED',409);
  const size=spec.cellMeters||500,view=miningMapViewport(source,size);
  if(!bases.has(id))bases.set(id,(async()=>{
   const apiKey=deps.key??process.env.GOOGLE_MAPS_API_KEY?.trim();if(!apiKey)throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);
   const url=new URL('https://maps.googleapis.com/maps/api/staticmap');
   // Only viewport is sent to Google. Incident positions, labels, counts and files stay on our server.
   url.search=new URLSearchParams({center:view.center.lat.toFixed(7)+','+view.center.lng.toFixed(7),zoom:String(view.zoom),size:'640x400',scale:'2',maptype:'roadmap',language:'es',region:'mx',format:'png',key:apiKey}).toString();
   let response:Response;try{
    mapBudget.throwIfAborted();
    response=await(deps.fetchImage||fetchSignedGoogleMapsImage)((deps.sign||signGoogleMapsUrl)(url),AbortSignal.any([mapBudget,AbortSignal.timeout(20000)]));
   }catch{throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);}
   if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png')||response.headers.has('x-staticmap-api-warning'))throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);
   const bytes=Buffer.from(await readBoundedImageResponse(response,4000000));if(bytes.length<1000||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);
   const background=await loadImage(bytes);
   if(background.width!==1280||background.height!==800)throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);
   return background;
  })());
  let background;
  try{background=await bases.get(id)!;}
  catch{
   if(deps.allowGridFallback&&out[found].mime.startsWith('image/svg+xml'))continue;
   throw new AnalysisError('MAP_BASE_UNAVAILABLE',503);
  }
  const canvas=createCanvas(1600,1152),ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,1600,1152);
  const name=source.name.trim()||source.id;
  ctx.fillStyle='#132e4a';ctx.font='bold 30px Arial';ctx.fillText((product.kind==='points'?'Ubicación':product.kind==='areas'?'Reportes por zona':'Concentración')+' de reportes',64,58);
  ctx.font='24px Arial';ctx.fillText(name.slice(0,95),64,96);
  ctx.drawImage(background,160,140,1280,800);
  // Preserve Google's full unmodified attribution strip; overlays are clipped above it.
  ctx.save();ctx.beginPath();ctx.rect(160,140,1280,752);ctx.clip();ctx.translate(160,140);
  let max=1;
  if(product.kind==='points'){
   for(const row of view.rows){const point=view.project(row.lat!,row.lng!);ctx.beginPath();ctx.arc(point.x,point.y,4.5,0,Math.PI*2);ctx.fillStyle='rgba(0,83,165,0.6)';ctx.fill();ctx.strokeStyle='rgba(255,255,255,0.8)';ctx.lineWidth=1;ctx.stroke();}
  }else{
   const cells=spatialConcentration(source,size);max=Math.max(...cells.map(c=>c.count));
   const dlat=size/111320,cos=Math.cos(view.rows.reduce((s,r)=>s+r.lat!,0)/view.rows.length*Math.PI/180),dlng=size/(111320*cos);
   for(const cell of cells){const point=view.project(cell.lat,cell.lng),a=view.project(cell.lat+dlat/2,cell.lng-dlng/2),b=view.project(cell.lat-dlat/2,cell.lng+dlng/2),ratio=cell.count/max;
    if(product.kind==='heatmap'){const radius=Math.max(18,Math.abs(b.x-a.x)*0.85),gradient=ctx.createRadialGradient(point.x,point.y,0,point.x,point.y,radius);gradient.addColorStop(0,'rgba(210,30,20,'+(0.25+0.5*ratio)+')');gradient.addColorStop(0.5,'rgba(255,150,0,'+(0.15+0.25*ratio)+')');gradient.addColorStop(1,'rgba(255,210,30,0)');ctx.fillStyle=gradient;ctx.fillRect(point.x-radius,point.y-radius,radius*2,radius*2);}
    else{ctx.fillStyle='rgba(220,45,20,'+(0.18+0.5*ratio)+')';ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.strokeStyle='rgba(255,255,255,0.6)';ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);}
   }
  }
  ctx.restore();ctx.fillStyle='#132e4a';ctx.font='23px Arial';
  ctx.fillText(prepared.from.split('-').reverse().join('/')+' al '+prepared.to.split('-').reverse().join('/')+'  |  '+view.rows.length.toLocaleString('es-MX')+' reportes ubicados',64,990);
  ctx.font='22px Arial';
  if(product.kind==='points'){ctx.fillStyle='#0053a5';ctx.beginPath();ctx.arc(79,1030,7,0,2*Math.PI);ctx.fill();ctx.fillStyle='#132e4a';ctx.fillText('Cada punto representa un reporte; varios pueden coincidir.',100,1038);}
  else{const g=ctx.createLinearGradient(64,0,354,0);g.addColorStop(0,'#fff0b0');g.addColorStop(0.5,'#ff9b30');g.addColorStop(1,'#cf2015');ctx.fillStyle=g;ctx.fillRect(64,1015,290,22);ctx.fillStyle='#132e4a';ctx.fillText('Menor a mayor concentración  |  Zonas de '+size+' m  |  Máximo: '+max+' reportes',375,1038);}
  ctx.font='20px Arial';ctx.fillText('Base cartográfica: Google Maps. Los colores se calculan con los registros del expediente.',64,1080);
  const metersPerPixel=156543.03392804097*Math.cos(view.center.lat*Math.PI/180)/(2**view.zoom*2),maxMeters=240*metersPerPixel,power=10**Math.floor(Math.log10(maxMeters)),scaleMeters=[1,2,5,10].map(n=>n*power).filter(n=>n<=maxMeters).at(-1)||power,length=scaleMeters/metersPerPixel;
  ctx.strokeStyle='#132e4a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(1140,1110);ctx.lineTo(1140+length,1110);ctx.moveTo(1140,1102);ctx.lineTo(1140,1118);ctx.moveTo(1140+length,1102);ctx.lineTo(1140+length,1118);ctx.stroke();ctx.font='20px Arial';ctx.fillStyle='#132e4a';ctx.fillText((scaleMeters>=1000?scaleMeters/1000+' km':scaleMeters+' m'),1140,1095);ctx.font='bold 24px Arial';ctx.fillText('N',1470,165);ctx.beginPath();ctx.moveTo(1480,180);ctx.lineTo(1480,225);ctx.moveTo(1472,190);ctx.lineTo(1480,180);ctx.lineTo(1488,190);ctx.stroke();
  out[found]={key,name:product.kind+'-'+index+'.png',mime:'image/png',encoding:'base64',content:canvas.toBuffer('image/png').toString('base64')};
 }
 return out;
}
