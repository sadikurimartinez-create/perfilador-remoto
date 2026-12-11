import type {Dimension,SourceSnapshot} from './executionTypes';
import type {ProductKind} from './model';
// SVG is generated from numeric aggregates and XML-escaped labels only.
const x=(v:unknown)=>String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'�').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const palette=['#2563eb','#059669','#d97706','#dc2626','#7c3aed','#0891b2','#db2777','#65a30d','#475569','#9333ea','#ea580c','#0d9488'];
const svg=(title:string,from:string,to:string,body:string,note:string,source:SourceSnapshot)=>`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="720" viewBox="0 0 1000 720" role="img"><title>${x(title)}</title><metadata>${x(JSON.stringify({sourceId:source.id,version:source.version,sha256:source.sha256,from,to,filteredRows:source.rows.length,engine:'INCIDENCE_MINING_V1'}))}</metadata><rect width="1000" height="720" fill="white"/><g font-family="Arial,sans-serif" fill="#0f172a"><text x="32" y="30" font-size="22">${x(title.slice(0,80))}</text><text x="32" y="53" font-size="18">${x(from)} — ${x(to)}</text>${body}<text x="32" y="680" font-size="16">${x(('Fuente: '+source.name.slice(0,75)+'; registros: '+source.rows.length).slice(0,110))}</text><text x="32" y="700" font-size="14">${x(note)}</text></g></svg>`;
export function chartSvg(source:SourceSnapshot,kind:ProductKind,dimension:Dimension,from:string,to:string,forecast?:{month:string;estimate:number;lower:number;upper:number}[],forecastNote?:string){
  const groups=new Map<string,number>();
  for(const r of source.rows){const key=dimension==='month'?r.date.slice(0,7):dimension==='hour'?(r.hour===null?'Sin hora':String(r.hour).padStart(2,'0')):dimension==='area'?(r.area||'Sin área'):r.offence;groups.set(key,(groups.get(key)||0)+1);}
  let values=[...groups].map(([label,count])=>({label,count}));
  let body='';
  if(forecast?.length&&kind==='trend'&&dimension==='month'){
    const index=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
    const label=(n:number)=>`${Math.floor(n/12)}-${String(n%12+1).padStart(2,'0')}`;
    const ordered=[...groups.keys()].sort();const first=index(forecastNote&&ordered.length?ordered[0]:from),last=index(forecast.at(-1)!.month),lastObserved=index(forecastNote&&ordered.length?ordered.at(-1)!:to);
    const observed=forecastNote?ordered.map(month=>({month,count:groups.get(month)!})):Array.from({length:lastObserved-first+1},(_,i)=>({month:label(first+i),count:groups.get(label(first+i))||0}));
    const max=Math.max(1,...observed.map(v=>v.count),...forecast.map(v=>v.upper)),px=(m:string)=>80+(index(m)-first)/(last-first)*825,py=(v:number)=>590-v/max*470;
    const band=[...forecast.map(v=>`${px(v.month)},${py(v.upper)}`),...forecast.toReversed().map(v=>`${px(v.month)},${py(v.lower)}`)].join(' ');
    body=`<path d="M80 95 V590 H920" stroke="#64748b" fill="none"/><polygon points="${band}" fill="#f59e0b" fill-opacity="0.2"/><polyline points="${observed.map(v=>`${px(v.month)},${py(v.count)}`).join(' ')}" stroke="#2563eb" stroke-width="3" fill="none"/><polyline points="${forecast.map(v=>`${px(v.month)},${py(v.estimate)}`).join(' ')}" stroke="#d97706" stroke-width="3" stroke-dasharray="7 5" fill="none"/>`;
    body+=forecast.map(v=>`<circle cx="${px(v.month)}" cy="${py(v.estimate)}" r="4" fill="#d97706"/><text x="${px(v.month)-24}" y="${py(v.estimate)-10}" font-size="16">${v.estimate}</text>`).join('');
    for(let i=first;i<=last;i++)if((i-first)%Math.ceil((last-first+1)/10)===0||i===last)body+=`<text x="${px(label(i))-20}" y="617" font-size="14">${label(i)}</text>`;
    body+='<text x="100" y="87" font-size="18" fill="#2563eb">Observado</text><text x="240" y="87" font-size="18" fill="#d97706">'+x('Estimación y rango orientativo')+'</text>';
    for(let tick=0;tick<=5;tick++)body+=`<text x="42" y="${594-tick/5*470}" font-size="14">${(max*tick/5).toFixed(max<5?1:0)}</text>`;
  }else if(!values.length)body='<text x="80" y="200">Sin registros para los filtros validados.</text>';
  else if(kind==='bars'){
    values.sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
    if(values.length>20)values=[...values.slice(0,20),{label:'Otras categorías (agrupadas)',count:values.slice(20).reduce((s,b)=>s+b.count,0)}];
    const max=Math.max(...values.map(b=>b.count));
    body=values.map((b,i)=>`<text x="30" y="${90+i*26}" font-size="16">${x(b.label.slice(0,28))}</text><rect x="300" y="${76+i*26}" width="${(b.count/max*570).toFixed(2)}" height="18" fill="#2563eb"/><text x="${310+b.count/max*570}" y="${90+i*26}" font-size="16">${b.count}</text>`).join('');
  }else if(kind==='pie'){
    values.sort((a,b)=>b.count-a.count);if(values.length>11)values=[...values.slice(0,11),{label:'Otras categorías (agrupadas)',count:values.slice(11).reduce((s,b)=>s+b.count,0)}];
    const total=values.reduce((s,b)=>s+b.count,0);let angle=-Math.PI/2;
    body=values.map((b,i)=>{const next=angle+b.count/total*2*Math.PI,c=palette[i%palette.length];const path=values.length===1?`<circle cx="290" cy="340" r="210" fill="${c}"/>`:`<path d="M290,340 L${290+210*Math.cos(angle)},${340+210*Math.sin(angle)} A210,210 0 ${next-angle>Math.PI?1:0},1 ${290+210*Math.cos(next)},${340+210*Math.sin(next)} Z" fill="${c}"/>`;angle=next;return `${path}<rect x="550" y="${105+i*37}" width="14" height="14" fill="${c}"/><text x="575" y="${117+i*37}" font-size="16">${x(b.label.slice(0,28))}: ${b.count} (${(b.count/total*100).toFixed(1)}%)</text>`;}).join('');
  }else{
    values.sort((a,b)=>a.label.localeCompare(b.label));const max=Math.max(1,...values.map(b=>b.count));
    const month=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
    const position=(i:number)=>dimension==='month'?(month(values[i].label)-month(values[0].label))/Math.max(1,month(values.at(-1)!.label)-month(values[0].label)):i/Math.max(1,values.length-1);
    const coordinate=(i:number)=>`${80+position(i)*825},${590-values[i].count/max*475}`;
    const path=values.map((_,i)=>`${i===0||(dimension==='month'&&month(values[i].label)-month(values[i-1].label)>1)?'M':'L'}${coordinate(i)}`).join(' ');
    body=`<path d="M80 90 V590 H920" fill="none" stroke="#64748b"/><path d="${path}" fill="none" stroke="#2563eb" stroke-width="3"/>`;
    body+=values.map((b,i)=>`<circle cx="${80+position(i)*825}" cy="${590-b.count/max*475}" r="2" fill="#2563eb"/>`).join('');
    body+=values.filter((_,i)=>i%Math.ceil(values.length/10)===0||i===values.length-1).map(b=>{const i=values.indexOf(b);return `<text x="${80+position(i)*825}" y="620" font-size="14">${x(b.label.slice(0,12))}</text><text x="${80+position(i)*825}" y="${575-b.count/max*475}" font-size="14">${b.count}</text>`;}).join('');
    for(let tick=0;tick<=5;tick++)body+=`<text x="42" y="${594-tick/5*475}" font-size="14">${(max*tick/5).toFixed(max<5?1:0)}</text>`;
  }
  const titles:Record<string,string>={bars:'Comparación de reportes',pie:'Distribución de reportes',trend:'Evolución de reportes'};return svg((titles[kind]||'Reportes')+' — '+source.name,from,to,body,forecast?.length?'Estimación y rango orientativo sin probabilidad calibrada. Consulta la evaluación en el informe.':'Conteos de los registros analizados. Las categorías agrupadas se conservan completas en CSV.',source);
}
export function mapSvg(source:SourceSnapshot,kind:ProductKind,from:string,to:string,cellMeters=500){
  const rows=source.rows.filter(r=>r.lat!==null&&r.lng!==null),referenceLat=rows.reduce((s,r)=>s+r.lat!,0)/rows.length;
  const cos=Math.cos(referenceLat*Math.PI/180),project=(lat:number,lng:number)=>({mx:lng*111320*cos,my:lat*111320});
  const points=rows.map(r=>project(r.lat!,r.lng!));
  let xmin=Math.min(...points.map(p=>p.mx)),xmax=Math.max(...points.map(p=>p.mx)),ymin=Math.min(...points.map(p=>p.my)),ymax=Math.max(...points.map(p=>p.my));
  const span=Math.max(xmax-xmin,ymax-ymin,1000)*1.1,cx=(xmin+xmax)/2,cy=(ymin+ymax)/2;
  xmin=cx-span/2;xmax=cx+span/2;ymin=cy-span/2;ymax=cy+span/2;
  const px=(n:number)=>100+(n-xmin)/span*520,py=(n:number)=>620-(n-ymin)/span*520;
  let body='<defs><clipPath id="map"><rect x="100" y="100" width="520" height="520"/></clipPath><filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter></defs><rect x="100" y="100" width="520" height="520" fill="#f1f5f9" stroke="#64748b"/>';
  for(let i=0;i<=4;i++){const at=100+i*130;body+=`<path d="M${at} 100 V620 M100 ${at} H620" stroke="#cbd5e1" stroke-width="1"/><text x="${at}" y="641" font-size="14">${((xmin+i*span/4)/(111320*cos)).toFixed(4)}°</text><text x="30" y="${at+3}" font-size="14">${((ymax-i*span/4)/111320).toFixed(4)}°</text>`;}
  body+='<g clip-path="url(#map)">';
  if(kind==='points')body+=points.map(p=>`<circle cx="${px(p.mx).toFixed(2)}" cy="${py(p.my).toFixed(2)}" r="2.5" fill="#2563eb" fill-opacity="0.55"/>`).join('');
  else{
    const cells=new Map<string,{mx:number;my:number;count:number}>();
    for(const p of points){const a=Math.floor(p.mx/cellMeters),b=Math.floor(p.my/cellMeters),key=`${a}:${b}`;if(!cells.has(key))cells.set(key,{mx:a*cellMeters,my:b*cellMeters,count:0});cells.get(key)!.count++;}
    const max=Math.max(...[...cells.values()].map(c=>c.count));
    body+=[...cells.values()].map(c=>{const intensity=Math.max(0.12,c.count/max);return kind==='heatmap'?`<circle cx="${px(c.mx+cellMeters/2)}" cy="${py(c.my+cellMeters/2)}" r="${Math.max(10,cellMeters/span*520)}" fill="#dc2626" opacity="${intensity}" filter="url(#blur)"/>`:`<rect x="${px(c.mx)}" y="${py(c.my+cellMeters)}" width="${cellMeters/span*520}" height="${cellMeters/span*520}" fill="#dc2626" fill-opacity="${intensity}" stroke="#fff" stroke-width="0.3"/>`;}).join('');
    body+=`</g><text x="655" y="190" font-size="18">Máximo por celda: ${max}</text><g>`;
  }
  body+=`</g><text x="655" y="120" font-size="13">${rows.length} registros con coordenadas</text><text x="655" y="145" font-size="16">${source.rows.length-rows.length} registros sin coordenadas utilizables</text><text x="655" y="220" font-size="16">${kind==='heatmap'?'Calor relativo en celdas de '+cellMeters+' m':kind==='areas'?'Conteo en celdas de '+cellMeters+' m':'Un punto por registro georreferenciado'}</text><text x="655" y="245" font-size="16">Norte ↑ · Longitud/latitud WGS84</text><text x="655" y="270" font-size="16">Sin mapa vial ni límites oficiales.</text><text x="655" y="295" font-size="16">Proyección local aproximada.</text>`;
  return svg(`${source.name} · ${kind}`,from,to,body,'Cuadrícula de coordenadas. Los puntos representan reportes y no identifican domicilios ni responsables.',source);
}
