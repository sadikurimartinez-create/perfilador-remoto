'use client';
import type {GangEntity} from './pandillas.mapper';
import {parseSelectedBaseMap} from './pandillasSelectedBaseMapContract';
import {readBoundedReportJson} from './pandillasReportFinalGenerationClient';
import {executiveMapData,executiveMapViewport,mapMercator,executiveMapPinLayout,type ExecutiveMapData} from './executiveSheetMap';
import type {SheetRaster} from './executiveSheetPdf';

export async function executiveRaster(source:string|undefined,signal:AbortSignal,maxWidth=480,maxHeight=640):Promise<SheetRaster|null>{
 if(!source)return null;
 let url=source;if(!source.startsWith('data:image/')&&!(source.startsWith('/')&&!source.startsWith('//'))){try{const remote=new URL(source);if(remote.protocol!=='https:')return null;url='/api/proxy-image?'+new URLSearchParams({url:source});}catch{return null;}}
 try{
  const r=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])});
  if(!r.ok||!/^image\/(png|jpeg|webp)/i.test(r.headers.get('content-type')??''))return null;const blob=await r.blob();if(blob.size>12*1024*1024)return null;
  const image=await createImageBitmap(blob);try{const factor=Math.min(1,maxWidth/image.width,maxHeight/image.height),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*factor));canvas.height=Math.max(1,Math.round(image.height*factor));const c=canvas.getContext('2d');if(!c)return null;c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(image,0,0,canvas.width,canvas.height);return {data:canvas.toDataURL('image/jpeg',.9),width:canvas.width,height:canvas.height};}finally{image.close();}
 }catch{if(signal.aborted)throw new DOMException('Cancelado','AbortError');return null;}
}
export async function loadExecutiveMapData(gang:GangEntity,signal:AbortSignal){
 try{const r=await fetch('/api/pandillas/selected-base-map',{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(50000)]),headers:{'Content-Type':'application/json'},body:JSON.stringify({gangIds:[gang.id]})});
  if(r.status===401||r.status===403)throw Error('EXECUTIVE_SHEET_DENIED');if(!r.ok)return executiveMapData(gang,[],true);
  const body=await readBoundedReportJson(r,4*1024*1024),map=parseSelectedBaseMap(body.map,[gang.id!]);
  return executiveMapData(gang,map.gangs.flatMap(g=>(g.items??[]).flatMap(i=>i.value?.visualizationEligibility==='BASE_CARTOGRAPHY_ONLY'?[{label:i.value.name,geometry:i.value.geometry}]:[])));
 }catch(e){if(signal.aborted||e instanceof Error&&e.message==='EXECUTIVE_SHEET_DENIED')throw e;return executiveMapData(gang,[],true);}
}
export async function renderExecutiveMap(data:ExecutiveMapData,signal:AbortSignal,logicalHeight=400):Promise<{map:SheetRaster|null;notes:string[]}>{
 const viewport=executiveMapViewport(data,logicalHeight),notes=['R: reunión (violeta). Z: influencia (ocre). Radios: 250 m. Cuando coinciden, un centro común conecta con los dos pines desplazados; los radios conservan su centro real.'];
 const colonyLabels=[...new Set(data.areas.filter(area=>area.kind==='COLONY').map(area=>area.label))];
 if(colonyLabels.length)notes.push('Colonia sombreada: '+colonyLabels.join(', ')+'. Contexto cartográfico; no acredita una zona de control.');
 if(data.contextUnavailable)notes.push('Límites de colonia no disponibles en esta consulta.');
 if(!data.areas.some(a=>a.kind==='ZONE'))notes.push('Sin polígono de influencia registrado utilizable.');
 if(!data.meetings.length)notes.push('Sin lugares de reunión georreferenciados registrados.');
 else notes.push(...data.meetings.slice(0,1).map(m=>'R: '+m.label+'.'));
 if(!viewport)return {map:null,notes:[...notes,'No hay referencias geográficas suficientes para representar el mapa.']};
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=logicalHeight*2;const c=canvas.getContext('2d');if(!c)return {map:null,notes:[...notes,'No se pudo generar el mapa.']};c.scale(2,2);
 const center=mapMercator(viewport.center.lat,viewport.center.lng),scale=256*2**viewport.zoom;
 const project=(p:number[])=>{const m=mapMercator(p[1],p[0]);return {x:320+(m.x-center.x)*scale,y:logicalHeight/2+(m.y-center.y)*scale};};
 if(data.roads?.length){
  c.fillStyle='#f1f0eb';c.fillRect(0,0,640,logicalHeight);
  c.save();c.beginPath();c.rect(0,0,640,logicalHeight);c.clip();c.lineJoin='round';
  for(const color of ['#c6c5c0','#ffffff']){c.strokeStyle=color;c.lineWidth=color==='#ffffff'?3:5;for(const road of data.roads)for(const line of road.lines){c.beginPath();line.forEach((point,i)=>{const p=project(point);if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);});c.stroke();}}
  const occupied=new Set<string>(),named=new Set<string>();c.font='9px Arial';c.textAlign='center';c.textBaseline='middle';
  for(const road of data.roads){if(!road.name||named.has(road.name)||/^(sin nombre|ninguno)$/i.test(road.name))continue;let best:{x:number;y:number;angle:number;length:number}|undefined;
   for(const line of road.lines)for(let i=1;i<line.length;i++){const a=project(line[i-1]),b=project(line[i]),length=Math.hypot(b.x-a.x,b.y-a.y),x=(a.x+b.x)/2,y=(a.y+b.y)/2;if(x<40||x>600||y<25||y>logicalHeight-60)continue;if(!best||length>best.length)best={x,y,angle:Math.atan2(b.y-a.y,b.x-a.x),length};}
   if(!best||best.length<25)continue;const key=Math.floor(best.x/95)+':'+Math.floor(best.y/40);if(occupied.has(key))continue;occupied.add(key);named.add(road.name);c.save();c.translate(best.x,best.y);let angle=best.angle;if(angle>Math.PI/2)angle-=Math.PI;if(angle<-Math.PI/2)angle+=Math.PI;c.rotate(angle);c.lineWidth=3;c.strokeStyle='#ffffff';c.strokeText(road.name,0,0);c.fillStyle='#45515b';c.fillText(road.name,0,0);c.restore();
  }
  c.restore();c.textBaseline='alphabetic';notes.push('Fondo de calles y nombres: INEGI, catálogo oficial de vialidades, copia local del 20/10/2026.');
 }else{
  const query=new URLSearchParams({provider:'google-static-map',center:viewport.center.lat+','+viewport.center.lng,zoom:String(viewport.zoom),size:'640x'+logicalHeight,scale:'2',maptype:'roadmap'});
  const background=await executiveRaster('/api/proxy-image?'+query,signal,1280,logicalHeight*2);
  if(background){const image=new Image();image.src=background.data;await image.decode();c.drawImage(image,0,0,640,logicalHeight);}else throw Error('EXECUTIVE_MAP_BACKGROUND_UNAVAILABLE');
 }
 c.save();c.beginPath();c.rect(0,0,640,logicalHeight);c.clip();
 for(const a of [...data.areas].sort((a,b)=>(a.kind==='COLONY'?0:a.kind==='MEETING'?2:a.pinned?3:1)-(b.kind==='COLONY'?0:b.kind==='MEETING'?2:b.pinned?3:1))){c.beginPath();for(const ring of a.rings){ring.forEach((p,i)=>{const v=project(p);if(i)c.lineTo(v.x,v.y);else c.moveTo(v.x,v.y);});c.closePath();}c.fillStyle=a.kind==='COLONY'?'#0891b218':a.kind==='MEETING'?'#7c3aed18':'#a0804328';c.strokeStyle=a.kind==='COLONY'?'#0e7490':a.kind==='MEETING'?'#7c3aed':'#9a6b22';c.lineWidth=a.kind==='MEETING'?5:2;c.fill('evenodd');c.stroke();}
 for(const line of data.lines){c.beginPath();line.points.forEach((p,i)=>{const v=project(p);if(i)c.lineTo(v.x,v.y);else c.moveTo(v.x,v.y);});c.strokeStyle='#9a6b22';c.lineWidth=4;c.stroke();}
 const layout=executiveMapPinLayout(data,project);
 for(const pin of layout.pins){if(pin.displaced){c.beginPath();c.moveTo(pin.center.x,pin.center.y);c.lineTo(pin.label.x,pin.label.y);c.strokeStyle='white';c.lineWidth=4;c.stroke();c.strokeStyle=pin.color;c.lineWidth=2;c.stroke();}c.fillStyle=pin.color;c.beginPath();c.arc(pin.label.x,pin.label.y,12,0,Math.PI*2);c.fill();c.strokeStyle='white';c.lineWidth=2;c.stroke();c.fillStyle='white';c.font='bold 12px Arial';c.textAlign='center';c.fillText(pin.letter,pin.label.x,pin.label.y+4);}
 if(layout.common){c.beginPath();c.arc(layout.common.x,layout.common.y,4,0,Math.PI*2);c.fillStyle='#18354f';c.fill();c.strokeStyle='white';c.lineWidth=1.5;c.stroke();}
 c.restore();c.fillStyle='white';c.fillRect(599,8,30,44);c.fillStyle='#18354f';c.font='bold 13px Arial';c.textAlign='center';c.fillText('N',614,23);c.beginPath();c.moveTo(614,29);c.lineTo(608,44);c.lineTo(620,44);c.fill();
 const metersPerPixel=156543.03392*Math.cos(viewport.center.lat*Math.PI/180)/2**viewport.zoom,meters=[50,100,200,500,1000,2000,5000,10000,20000].filter(n=>n/metersPerPixel<100).pop()??50,pixels=meters/metersPerPixel;
 c.fillStyle='white';c.fillRect(10,logicalHeight-50,140,33);c.strokeStyle='#18354f';c.lineWidth=2;c.beginPath();c.moveTo(20,logicalHeight-43);c.lineTo(20,logicalHeight-35);c.lineTo(20+pixels,logicalHeight-35);c.lineTo(20+pixels,logicalHeight-43);c.stroke();c.font='10px Arial';c.fillStyle='#18354f';c.textAlign='left';c.fillText((meters>=1000?meters/1000+' km':meters+' m')+' · escala central',20,logicalHeight-22);
 notes.push('La ubicación registrada no acredita control territorial.');return {map:{data:canvas.toDataURL('image/png'),width:1280,height:logicalHeight*2},notes};
}
