import {sweepReferenceId} from './selectiveSweep';
import {sweepGangColors,domicileSymbolForColor} from './selectiveSweepMap';
import type {TerritorialSweepResult,TerritorialSource} from './territorialSweep';
export interface TerritorialHeatFilter {category:string;source:'ALL'|TerritorialSource}
export const ALL_TERRITORIAL_HEAT:TerritorialHeatFilter={category:'ALL',source:'ALL'};
export const heatMercator=(lat:number,lng:number)=>({x:(lng+180)/360,y:(1-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/Math.PI)/2});
const inverse=(x:number,y:number)=>({lng:x*360-180,lat:Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI});
export function territorialHeatViewport(result:Pick<TerritorialSweepResult,'colonies'>){
 let minX=1,maxX=0,minY=1,maxY=0,points=0;
 const scan=(v:any)=>{if(typeof v?.[0]==='number'){const p=heatMercator(v[1],v[0]);minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);points++;}else if(Array.isArray(v))v.forEach(scan);};result.colonies.forEach(c=>scan(c.geometry.coordinates));
 if(!points)return null;const x=(minX+maxX)/2,y=(minY+maxY)/2,zoom=Math.max(6,Math.min(18,Math.floor(Math.min(Math.log2(560/(256*Math.max(.000001,maxX-minX))),Math.log2(370/(256*Math.max(.000001,maxY-minY))))))),scale=256*2**zoom;
 return {center:inverse(x,y),zoom,width:640 as const,height:480 as const,bounds:{west:inverse(x-320/scale,y).lng,east:inverse(x+320/scale,y).lng,north:inverse(x,y-240/scale).lat,south:inverse(x,y+240/scale).lat}};
}
export function territorialHeatCells(result:TerritorialSweepResult,filter:TerritorialHeatFilter){return (result.statistics?.heatCells??[]).filter(c=>(filter.source==='ALL'||c.source===filter.source)&&(filter.category==='ALL'||c.category===filter.category));}
export function territorialHeatScale(result:TerritorialSweepResult){const groups=new Map<string,number>();for(const c of result.statistics?.heatCells??[])groups.set(c.cellId,(groups.get(c.cellId)??0)+c.records);return Math.max(1,...groups.values());}
/** Same self-contained SVG in the interactive overlay and print. The clip is the
 * union of verified polygons; holes remain holes. No source report points enter it. */
export function territorialHeatSvg(result:TerritorialSweepResult,filter:TerritorialHeatFilter=ALL_TERRITORIAL_HEAT,backgroundDataUrl?:string|null){
 const view=territorialHeatViewport(result);if(!view)return '';
 const center=heatMercator(view.center.lat,view.center.lng),scale=256*2**view.zoom,project=(lng:number,lat:number)=>{const p=heatMercator(lat,lng);return {x:320+(p.x-center.x)*scale,y:240+(p.y-center.y)*scale};};
 const paths=result.colonies.flatMap(c=>{const parts=c.geometry.type==='Polygon'?[c.geometry.coordinates]:c.geometry.coordinates;return parts.map(rings=>rings.map(ring=>ring.map(([lng,lat],i)=>{const p=project(lng,lat);return (i?'L':'M')+p.x.toFixed(3)+' '+p.y.toFixed(3);}).join(' ')+'Z').join(' '));});
 const metersPerPixel=156543.03392*Math.cos(view.center.lat*Math.PI/180)/2**view.zoom;
 const kernels=territorialHeatCells(result,filter).map(c=>{const p=project(c.lng,c.lat),color=territorialCategoryColor(result,c.category);return '<circle cx="'+p.x.toFixed(3)+'" cy="'+p.y.toFixed(3)+'" r="'+(territorialCircleRadius(result,c.category,c.source)/metersPerPixel).toFixed(3)+'" fill="'+color+'" fill-opacity=".28" stroke="'+color+'" stroke-width="'+(c.source==='EMERGENCY'?3:1)+'"><title>'+escapeSvg(c.category+' · '+c.records+' registros')+'</title></circle>';}).join('');
 const safeBackground=backgroundDataUrl&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(backgroundDataUrl)?'<image href="'+backgroundDataUrl+'" width="640" height="480"/>':'';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480" role="img" aria-label="Registros por categoría en círculos">'+safeBackground+paths.map(d=>'<path d="'+d+'" fill="#0ea5e9" fill-opacity=".025" stroke="#075985" stroke-width="1.5" fill-rule="evenodd"/>').join('')+'<g>'+kernels+'</g></svg>';
}

const escapeSvg=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function territorialMapSvg(result:TerritorialSweepResult,filter:TerritorialHeatFilter=ALL_TERRITORIAL_HEAT,showHomes=true,showRadii=false,backgroundDataUrl?:string|null){
 const svg=territorialHeatSvg(result,filter,backgroundDataUrl),view=territorialHeatViewport(result);if(!view||!svg)return '';
 const center=heatMercator(view.center.lat,view.center.lng),scale=256*2**view.zoom,colors=sweepGangColors({targets:result.homes});let homes='';
 if(showHomes)for(const [index,h] of result.homes.entries()){if(h.geometry.type!=='Point')continue;const p=heatMercator(h.geometry.coordinates[1],h.geometry.coordinates[0]),x=320+(p.x-center.x)*scale,y=240+(p.y-center.y)*scale,color=colors.get(h.gangId)??'#2563eb',label=sweepReferenceId({targets:result.homes},h.key);
  if(showRadii){const radius=h.radiusMeters/(156543.03392*Math.cos(h.geometry.coordinates[1]*Math.PI/180)/2**view.zoom);homes+='<circle cx="'+x+'" cy="'+y+'" r="'+radius+'" fill="none" stroke="'+color+'" stroke-opacity=".6" stroke-width="1" stroke-dasharray="3 3"/>';}
  homes+='<g data-home-index="'+index+'" tabindex="0" role="button" aria-label="'+escapeSvg(h.gangName+' · '+label+' · '+h.label)+'" transform="translate('+x+' '+y+')"><g transform="scale(.7)">'+domicileSymbolForColor(color).replace(/^.*?<svg[^>]*>/,'').replace('</svg>','')+'</g><text y="23" text-anchor="middle" font-size="9" font-family="Arial" font-weight="bold" fill="'+color+'" stroke="white" stroke-width="3" paint-order="stroke">'+escapeSvg(label)+'</text></g>';
 }
 return svg.replace('</svg>','<g>'+homes+'</g></svg>');
}

export function territorialCategoryColor(result:Pick<TerritorialSweepResult,'input'>,category:string){const index=result.input.categories.slice().sort().indexOf(category);return `hsl(${(Math.max(0,index)*137.508)%360},75%,42%)`;}

export function territorialCircleRadius(result:Pick<TerritorialSweepResult,'input'>,category:string,source:string){return 60+Math.max(0,result.input.categories.slice().sort().indexOf(category))*8+(source==='EMERGENCY'?4:0);}
