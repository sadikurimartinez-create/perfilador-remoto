export const MAX_CORPUS_SOURCES=100;
export type CorpusOption={id:string;name:string;version:string;from:string;to:string;geographicReferences:string[];provenanceStatus:string};
export type CorpusGroup={key:string;label:string;sources:CorpusOption[]};
const normalized=(name:string)=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function corpusGroupLabel(name:string){
  const text=normalized(name);
  if(/autopart|cristalazo/.test(text))return 'Robo de autopartes y cristalazo';
  if(/fraude|extorsion/.test(text))return 'Fraude y extorsión';
  if(/feminicidio/.test(text))return 'Feminicidio';
  if(/homicidio/.test(text))return 'Homicidio';
  if(/transporte\s+publico/.test(text))return 'Robo en transporte público';
  if(/motociclet/.test(text))return 'Robo de motocicleta';
  if(/vehicul/.test(text))return 'Robo de vehículo';
  if(/negocio/.test(text))return 'Robo a negocio';
  if(/\bcasa\b|\brch\b|casa\s+habitacion/.test(text))return 'Robo a casa habitación';
  if(/\bpersona\b|transeunte/.test(text))return 'Robo a persona';
  if(/narcomenudeo/.test(text))return 'Narcomenudeo';
  if(/violencia\s+familiar/.test(text))return 'Violencia familiar';
  return name.split('·').map(part=>part.trim()).filter(part=>part&&!/lote parcial/i.test(part)&&!/^C5i 911$/i.test(part)).join(' · ')||name;
}
export function groupCorpusSources(sources:CorpusOption[]):CorpusGroup[]{
  const groups=new Map<string,CorpusGroup>();
  for(const source of sources){
    const label=corpusGroupLabel(source.name);
    if(!groups.has(label))groups.set(label,{key:label,label,sources:[]});
    groups.get(label)!.sources.push(source);
  }
  for(const group of groups.values())group.sources.sort((a,b)=>a.from.localeCompare(b.from)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,'es'));
}
export function toggleCorpusSources(selected:string[],sources:CorpusOption[],checked:boolean){
  const ids=new Set(sources.map(source=>source.id));
  return checked?[...new Set([...selected,...sources.filter(source=>source.provenanceStatus==='VERIFIED').map(source=>source.id)])]:selected.filter(id=>!ids.has(id));
}

export function corpusScopeLabel(reference:string){return reference.startsWith('C5I_911_OBSERVED_WGS84_WINDOW_')?'Área observada de registros C5i 911':reference;}
