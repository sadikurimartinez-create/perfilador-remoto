import type {GangEntity} from './pandillas.mapper';
export type ExecutiveField={key:string;label:string;kind?:'text'|'number'|'date'|'list'|'select'|'object'|'rows';required?:boolean;options?:readonly string[];fields?:ExecutiveField[];template?:Record<string,unknown>};
export class ExecutiveEditorValidationError extends Error {
 constructor(message:string,public section:string,public field:string){super(message);this.name='ExecutiveEditorValidationError';}
}
const text=(key:string,label:string):ExecutiveField=>({key,label});
const select=(key:string,label:string,options:string[]):ExecutiveField=>({key,label,kind:'select',options});
const coords:ExecutiveField[]=[{key:'lat',label:'Latitud',kind:'number'},{key:'lng',label:'Longitud',kind:'number'}];
export const EXECUTIVE_EDITOR_SECTIONS:{id:string;label:string;fields:ExecutiveField[]}[]=[
 {id:'general',label:'Datos generales',fields:[text('nombre','Nombre de la pandilla'),text('aliasConocidos','Alias conocidos'),select('estatus','Estatus',['Activa','Inactiva','En observación','Desarticulada','Sin determinar']),
 {key:'coloniasAsociadas',label:'Colonias asociadas',kind:'list'},{key:'municipiosAsociados',label:'Municipios asociados',kind:'list'},{key:'ilicitos',label:'Ilícitos registrados',kind:'list'},text('especificarOtroIlicito','Otro ilícito'),{key:'drogasConsumidas',label:'Drogas registradas',kind:'list'},text('modusOperandi','Modus operandi'),text('simbolosIdentificacion','Símbolos de identificación'),select('peligrosidad','Peligrosidad',['Bajo','Medio','Alto','Crítico']),text('resumenInteligencia','Resumen de inteligencia'),{key:'coordenadas',label:'Ubicación registrada',kind:'object',fields:coords}]},
 {id:'members',label:'Integrantes',fields:[{key:'integrantes',label:'Integrantes',kind:'rows',fields:[text('nombre','Nombre'),text('alias','Alias'),text('rol','Rol registrado'),{key:'edad',label:'Edad',kind:'number'},select('sexo','Sexo',['Masculino','Femenino','Otro']),text('estatusPandilla','Nivel dentro de la pandilla'),text('curp','CURP'),text('domicilioConocido','Domicilio registrado'),text('telefono','Teléfono'),text('telefonoRedes','Teléfono y redes'),text('antecedentes','Antecedentes'),text('detencionesPrevias','Detenciones previas'),text('ingresosCentrosInternamiento','Ingresos a centros de internamiento'),text('consumoDrogas','Consumo de drogas'),select('nivelViolencia','Nivel de violencia',['Bajo','Medio','Alto']),select('riesgoCriminogeno','Riesgo criminógeno',['Bajo','Medio','Alto','Crítico']),text('señasParticulares','Señas particulares'),text('tatuajes','Tatuajes'),text('cicatrices','Cicatrices'),text('marcasDistintivas','Marcas distintivas'),text('complexion','Complexión'),text('estatura','Estatura'),text('vestimentaUsual','Vestimenta usual'),text('vehiculosAsociados','Vehículos asociados'),text('lugarTrabajo','Lugar de trabajo'),text('actividadEconomica','Actividad económica'),text('escuela','Escuela'),text('fotografiaUrl','Referencia de fotografía existente'),{key:'georreferencia',label:'Ubicación del integrante',kind:'object',fields:coords}]}]},
 {id:'relationships',label:'Vínculos y redes',fields:[{key:'relaciones',label:'Vínculos',kind:'rows',fields:[{...select('tipo','Tipo de relación',['rival','asociado']),required:true},{...text('pandillaNombre','Pandilla vinculada'),required:true},{...text('tipoVinculo','Descripción del vínculo'),required:true},{key:'fechaInicio',label:'Fecha de inicio',kind:'date'},select('nivelSeveridad','Severidad',['Bajo','Medio','Alto','Crítico'])]}]},
 {id:'locations',label:'Zonas y reunión',fields:[]},
 {id:'zones',label:'Zonas y geometrías',fields:[{key:'geometrias',label:'Geometrías registradas',kind:'rows',fields:[text('nombre','Nombre de zona'),select('tipo','Tipo de geometría',['poligono','corredor','buffer','zona_riesgo']),{key:'radio',label:'Radio en metros',kind:'number'},select('nivelControlTerritorial','Nivel documentado de control',['Nulo','Bajo','Medio','Alto','Absoluto']),select('riskLevel','Nivel de riesgo',['low','medium','high']),{key:'puntos',label:'Puntos',kind:'rows',fields:coords}]},{key:'poligono',label:'Polígono heredado',kind:'rows',fields:coords},{key:'antagonicas',label:'Antagónicas registradas',kind:'list'}]},
 {id:'events',label:'Eventos históricos',fields:[{key:'cronologiaEventos',label:'Eventos',kind:'rows',fields:[{key:'fecha',label:'Fecha del evento',kind:'date'},text('titulo','Título del evento'),text('descripcion','Descripción del evento'),text('lugar','Lugar del evento'),select('gravedad','Gravedad',['Baja','Media','Alta','Crítica']),select('categoria','Categoría',['enfrentamiento','detencion','grafiti','expansion','otro'])]}]},
 {id:'graffiti',label:'Grafitis y evidencia visual',fields:[{key:'imagenesGrafiti',label:'Imágenes de grafitis',kind:'rows',fields:[text('descripcion','Descripción del grafiti'),select('tipo','Tipo de grafiti',['Identidad','Advertencia','Frontera','Punto de venta','Otro']),text('url','Referencia de imagen existente'),text('fechaRegistro','Fecha registrada')]},{key:'grafitiInfo',label:'Información de grafitis',kind:'object',fields:[text('texto','Texto'),text('simbolos','Símbolos'),text('patrones','Patrones'),text('imageUrl','Referencia de imagen existente')]}]},
 {id:'groupImages',label:'Fotografías grupales',fields:[]},
 {id:'files',label:'Anexos',fields:[{key:'archivosAnexos',label:'Archivos anexos',kind:'rows',fields:[text('nombre','Nombre del archivo'),text('contexto','Contexto del anexo')]}]},
];
export function executiveEditorPayload(baseline:GangEntity,proposed:GangEntity):GangEntity{
 if(!baseline.id||baseline.id.startsWith('static-gang-')||!baseline.projectId||proposed.id!==baseline.id||proposed.projectId!==baseline.projectId)throw Error('EDITOR_IDENTITY_CHANGED');
 if(JSON.stringify(proposed.integrantes)!==JSON.stringify(baseline.integrantes))throw Error('La información de integrantes se edita y guarda desde el dossier.');
 const allowed=new Set(EXECUTIVE_EDITOR_SECTIONS.flatMap(s=>s.fields.map(f=>f.key)));
 for(const key of new Set([...Object.keys(baseline),...Object.keys(proposed)]))if(!allowed.has(key)&&JSON.stringify((baseline as any)[key])!==JSON.stringify((proposed as any)[key]))throw Error('EDITOR_METADATA_CHANGED');
 if(!proposed.nombre.trim())throw new ExecutiveEditorValidationError('El nombre de la pandilla es obligatorio.','general','Nombre de la pandilla');
 const walk=(v:unknown)=>{if(typeof v==='number'&&!Number.isFinite(v))throw Error('Revise los valores numéricos.');if(v&&typeof v==='object')Object.values(v).forEach(walk);};walk(proposed);
 const coordinate=(v:any)=>{if(!v)return;if(typeof v.lat!=='number'||typeof v.lng!=='number'||Math.abs(v.lat)>90||Math.abs(v.lng)>180)throw Error('Complete latitud y longitud válidas.');};
 if(JSON.stringify(proposed.coordenadas)!==JSON.stringify(baseline.coordenadas))try{coordinate(proposed.coordenadas);}catch{throw new ExecutiveEditorValidationError('Complete latitud y longitud válidas.','general','Ubicación registrada: Latitud');}
 // Existing dossier records are immutable here and must not block unrelated gang edits.
 const remainingRelations=[...(baseline.relaciones??[])];
 for(const [i,r]of (proposed.relaciones??[]).entries()){
  const original=remainingRelations.findIndex(old=>JSON.stringify(old)===JSON.stringify(r));
  if(original>=0){remainingRelations.splice(original,1);continue;}
  if(!r.pandillaNombre?.trim())throw new ExecutiveEditorValidationError(`Vínculo ${i+1}: indique la pandilla vinculada. Su descripción se conserva.`,'relationships',`Vínculos ${i+1}: Pandilla vinculada`);
  if(!['rival','asociado'].includes(r.tipo))throw new ExecutiveEditorValidationError(`Vínculo ${i+1}: seleccione el tipo de relación.`,'relationships',`Vínculos ${i+1}: Tipo de relación`);
  if(!r.tipoVinculo?.trim())throw new ExecutiveEditorValidationError(`Vínculo ${i+1}: describa el vínculo.`,'relationships',`Vínculos ${i+1}: Descripción del vínculo`);
 }
 for(const [i,e]of (proposed.cronologiaEventos??[]).entries())if(!e.titulo?.trim()&&!baseline.cronologiaEventos?.some(old=>JSON.stringify(old)===JSON.stringify(e)))throw new ExecutiveEditorValidationError(`Evento ${i+1}: indique un título.`,'events',`Eventos ${i+1}: Título del evento`);
 for(const [i,g]of (proposed.geometrias??[]).entries()){
  if(baseline.geometrias?.some(old=>JSON.stringify(old)===JSON.stringify(g)))continue;
  for(const [j,p]of g.puntos.entries())try{coordinate(p);}catch{throw new ExecutiveEditorValidationError(`Geometría ${i+1}, punto ${j+1}: complete coordenadas válidas.`,'zones',`Geometrías registradas ${i+1}: Puntos ${j+1}: Latitud`);}
  if(g.radio!==undefined&&g.radio<=0)throw new ExecutiveEditorValidationError(`Geometría ${i+1}: el radio debe ser positivo.`,'zones',`Geometrías registradas ${i+1}: Radio en metros`);
 }
 if(JSON.stringify(proposed.poligono)!==JSON.stringify(baseline.poligono))for(const [i,p]of (proposed.poligono??[]).entries())try{coordinate(p);}catch{throw new ExecutiveEditorValidationError(`Vértice ${i+1}: complete coordenadas válidas.`,'zones',`Polígono heredado ${i+1}: Latitud`);}
 // The existing server independently preserves nominal associations; clients cannot submit them.
 const result=structuredClone(proposed);
 for(const key of ['coloniasAsociadas','municipiosAsociados','ilicitos','drogasConsumidas','antagonicas'] as const)if(result[key]) (result as any)[key]=result[key]!.map(v=>v.trim()).filter(Boolean);
 delete result.asociacionesTerritorialesNominalesPendientes;return result;
}

/** The module capture has no independent inputs for these fields. Do not replace
 * the editor's submitted values with an autogenerated summary or shape centroid. */
export function executiveDraftCapture(captured:GangEntity,draft:GangEntity|null):GangEntity{
 if(!draft)return captured;
 if(captured.id!==draft.id||captured.projectId!==draft.projectId)throw Error('EDITOR_IDENTITY_CHANGED');
 const result={...captured};
 for(const key of ['resumenInteligencia','coordenadas'] as const){
  if(Object.prototype.hasOwnProperty.call(draft,key))(result as any)[key]=structuredClone(draft[key]);
  else delete result[key];
 }
 return result;
}

export function executiveEditsVerified(baseline:GangEntity,submitted:GangEntity,readback:GangEntity):boolean{
 if(readback.id!==baseline.id||readback.projectId!==baseline.projectId||typeof readback.updatedAt!=='number'||readback.updatedAt<=(baseline.updatedAt??-1))return false;
 return EXECUTIVE_EDITOR_SECTIONS.flatMap(s=>s.fields.map(f=>f.key)).every(key=>JSON.stringify((baseline as any)[key])===JSON.stringify((submitted as any)[key])||JSON.stringify((submitted as any)[key])===JSON.stringify((readback as any)[key]));
}
