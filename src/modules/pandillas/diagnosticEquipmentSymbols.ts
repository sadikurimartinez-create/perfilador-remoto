/** Vector symbols also remain distinct when printed in grayscale. */
export const EQUIPMENT_SYMBOLS=[
 {match:/educaci|escuela/i,label:'Educación',color:'#2563eb',shape:'square',glyph:'E'},
 {match:/salud|médic|medic|hospital/i,label:'Salud',color:'#dc2626',shape:'cross',glyph:'+'},
 {match:/deport|recreaci/i,label:'Deporte y recreación',color:'#15803d',shape:'circle',glyph:'D'},
 {match:/cultur|museo/i,label:'Cultura',color:'#7e22ce',shape:'diamond',glyph:'C'},
] as const;
export function diagnosticEquipmentSymbol(category:string){return EQUIPMENT_SYMBOLS.find(s=>s.match.test(category))??{label:'Otro equipamiento',color:'#475569',shape:'square',glyph:'O'};}
export function renderDiagnosticEquipmentSymbol(category:string,x:number,y:number){
 const s=diagnosticEquipmentSymbol(category),outline='stroke="white" stroke-width="1"',shape=s.shape==='circle'?`<circle r="7" fill="${s.color}" ${outline}/>`:s.shape==='diamond'?`<path d="M0,-9 L9,0 L0,9 L-9,0 Z" fill="${s.color}" ${outline}/>`:s.shape==='cross'?`<path d="M-3,-8 H3 V-3 H8 V3 H3 V8 H-3 V3 H-8 V-3 H-3 Z" fill="${s.color}" ${outline}/>`:`<rect x="-7" y="-7" width="14" height="14" fill="${s.color}" ${outline}/>`;
 return `<g transform="translate(${x.toFixed(2)},${y.toFixed(2)})">${shape}${s.shape==='cross'?'':`<text text-anchor="middle" y="3" font-family="Arial" font-size="8" fill="white">${s.glyph}</text>`}</g>`;
}
