export function buildXTerritorialQuery(colony:string,municipality?:string|null){
 const literal=(value:string)=>value.replace(/["\\\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim();
 if(typeof colony!=='string'||!literal(colony)||colony.length>180||municipality&&municipality.length>100)throw new Error('X_LOCATION_REQUIRED');
 const location=[colony,municipality].filter((v):v is string=>typeof v==='string'&&Boolean(v.trim())).map(v=>`"${literal(v)}"`).join(' ');
 return `${location} (robo OR asalto OR homicidio OR balacera OR operativo OR seguridad OR violencia OR inundacion) -is:retweet lang:es`;
}
