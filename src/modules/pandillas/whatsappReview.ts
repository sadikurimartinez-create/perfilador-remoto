export const WA_REVIEW_TIME_ZONE = 'America/Mexico_City';
export const WA_REVIEW_SCHEDULE = '05:00';
export type WaFindingKind = 'PANDILLA' | 'INTEGRANTE' | 'EVENTO';
export type WaFindingState = 'PENDING' | 'DEFERRED' | 'DISCARDED' | 'INCORPORATED';
export type FieldSpec = {label:string;type:'text'|'list'|'date'|'age'|'enum';values?:readonly string[]};
const text=(label:string):FieldSpec=>({label,type:'text'}),list=(label:string):FieldSpec=>({label,type:'list'});
const enumeration=(label:string,values:readonly string[]):FieldSpec=>({label,type:'enum',values});
export const WA_CAPTURE_FIELDS:Record<WaFindingKind,Record<string,FieldSpec>>={
 PANDILLA:{nombre:text('Nombre de la pandilla'),aliasConocidos:text('Alias conocidos'),estatus:enumeration('Estatus',['Activa','Inactiva','En observación','Desarticulada','Sin determinar']),zonaInfluencia:text('Zona mencionada'),coloniasAsociadas:list('Colonia mencionada'),municipiosAsociados:list('Municipio mencionado'),ilicitos:enumeration('Hecho ilícito reportado',['Narcomenudeo','Robo','Extorsión','Homicidio','Lesiones','Daño en las cosas','Vandalismo','Otro']),especificarOtroIlicito:text('Otro hecho reportado'),drogasConsumidas:list('Sustancia mencionada'),modusOperandi:text('Modo de operación reportado'),simbolosIdentificacion:text('Símbolos descritos'),antagonicas:list('Pandilla antagónica mencionada'),'grafitiInfo.texto':text('Texto del graffiti'),'grafitiInfo.simbolos':text('Símbolos del graffiti'),'grafitiInfo.patrones':text('Patrones descritos del graffiti'),resumenInteligencia:text('Información documental reportada')},
 INTEGRANTE:{nombre:text('Nombre'),alias:text('Alias / apodo'),rol:text('Rol reportado'),edad:{label:'Edad expresamente reportada',type:'age'},fechaNacimiento:{label:'Fecha de nacimiento',type:'date'},estadoCivil:text('Estado civil'),antecedentes:text('Antecedentes reportados'),señasParticulares:text('Señas particulares'),tatuajes:text('Tatuajes descritos'),complexion:text('Complexión descrita'),estatura:text('Estatura reportada'),vestimentaUsual:text('Vestimenta reportada'),telefonoRedes:text('Redes / contacto'),vehiculosAsociados:text('Vehículo mencionado'),sexo:enumeration('Sexo expresamente reportado',['Masculino','Femenino','Otro']),curp:text('CURP expresamente reportada'),domicilioConocido:text('Domicilio reportado'),telefono:text('Teléfono'),detencionesPrevias:text('Detención reportada'),ingresosCentrosInternamiento:text('Ingreso a internamiento reportado'),consumoDrogas:text('Consumo expresamente reportado'),cicatrices:text('Cicatrices descritas'),marcasDistintivas:text('Marcas distintivas'),lugarTrabajo:text('Lugar de trabajo'),actividadEconomica:text('Actividad económica'),escuela:text('Escuela'),estatusPandilla:enumeration('Estatus reportado en la pandilla',['Líder','Segundo al mando','Reclutador','Distribuidor','Vigilante','Operador','Integrante','Exintegrante','Colaborador externo','Sicario','Narcomenudista','Halcón','Chofer','Encargado de punto','Enlace','Logística','No determinado','Otro'])},
 EVENTO:{titulo:text('Título del hecho'),descripcion:text('Descripción reportada'),fecha:{label:'Fecha explícita del hecho',type:'date'},categoria:enumeration('Tipo de evento',['enfrentamiento','detencion','grafiti','expansion','lesion','homicidio','otro']),gravedad:enumeration('Gravedad expresamente reportada',['Baja','Media','Alta','Crítica']),lugar:text('Lugar mencionado')},
};
/** Reviewed fields whose structure/authority cannot be manufactured by extraction. */
export const WA_MANUAL_FIELDS={
 PANDILLA:['id','projectId','pandillasCustody','informationReservation','inegiInfluenceSelection','denueSweepArea','fechaRegistro','peligrosidad','coordenadas','poligono','geometrias','relaciones','cronologiaEventos','imagenesGrafiti','integrantes','grafitiInfo.imageUrl','archivosAnexos','createdAt','updatedAt','createdBy','updatedBy','geoReportId','nivelRiesgo','asociacionesTerritorialesNominalesPendientes'],
 INTEGRANTE:['sharedProfileId','sharedProfileVersion','gangMemberships','requestedExistingMember','requestedGangMemberships','memberRecordId','galleryIdentityKey','previousMemberFingerprint','newMemberRecord','domicilios','blancoPrioritario','motivoBlancoPrioritario','otraClasificacionPrioritaria','domicilioPrivado','fotografiaUrl','nivelViolencia','riesgoCriminogeno','peligrosidadCalculada','georreferencia'],
 EVENTO:['id'],
};
export interface WaReviewMedia {assetId:string;mimeType:string;state:string;receivedAt:string;sourceSentAt:string}
export interface WaReviewSource {id:string;providerMessageId:string;groupId:string;groupName:string;groupRef:string;eventKind:string;sourceSentAt:string;receivedAt:string;ingestedAt:string;rawSha256:string;text:string;media:WaReviewMedia[];imageTranscripts?:Array<{assetId:string;text:string}>}
export interface WaProposedField {id:string;path:string;value:string;quote:string;sourceMessageId:string;assetId?:string}
export interface WaFinding {id:string;version:number;kind:WaFindingKind;status:WaFindingState;subject:string;gangNames:string[];summary:string;limitations:string;fields:WaProposedField[];sources:WaReviewSource[];createdAt:string;updatedAt:string;runId:string;model:string;fingerprint:string;incorporation?:{gangId?:string;memberRecordId?:string;eventId?:string;planId:string;actorId:string;at:string;fields:string[];mediaAssetIds:string[]};lastReview?:{actorId:string;at:string;note:string};sourceChanged?:boolean;reviewedChanges?:WaReviewPreview['differences'];reviewedPhotoSources?:Array<import('./whatsappReviewPhotoContext').WaPhotoCandidate&{kind:import('./whatsappReviewPhotos').WaMemberPhotoKind}>}
export interface WaSweepRun {id:string;trigger:'DAILY'|'MANUAL';status:'QUEUED'|'RUNNING'|'SUCCEEDED'|'RETRY'|'FAILED';createdAt:string;updatedAt:string;finishedAt?:string;requestedBy:string;messages:number;findings:number;attempts:number;errorCode?:string;coverage?:{from:string;through:string;pending:number};leaseUntil?:number;availableAt?:number}
export interface WaReviewTarget {mode:'EXISTING'|'CREATE'|'EVENT_ONLY';gangId?:string;custodyProjectId?:string;eventId?:string;memberMode?:'NEW'|'EXISTING'|'LINK';memberRecordId?:string;memberFingerprint?:string;sourceGangId?:string;name?:string;role?:string;confirmDistinct?:boolean}
export interface WaReviewChoice {memberPhotoCount?:number;photoContextId?:string;memberPhotos?:Array<{assetId:string;sourceMessageId:string;kind:import('./whatsappReviewPhotos').WaMemberPhotoKind}>;fieldIds:string[];mediaAssetIds:string[];replacements?:string[];target:WaReviewTarget}
export interface WaReviewPreview {planId:string;findingId:string;findingVersion:number;kind:WaFindingKind;gangName:string;targetGangId:string;differences:Array<{fieldId:string;label:string;before:unknown;after:unknown}>;mediaAssetIds:string[];sharedMemberships:string[];expiresAt:string;warnings:string[]}
export const waNormalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es-MX').replace(/\s+/g,' ').trim();
export function waLocalDay(now:Date){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:WA_REVIEW_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(type=>parts.find(part=>part.type===type)!.value).join('-');}
export function waDailyDue(now:Date){return Number(new Intl.DateTimeFormat('en-US',{timeZone:WA_REVIEW_TIME_ZONE,hour:'2-digit',hourCycle:'h23'}).format(now))>=5;}
export const waTime=(value?:string)=>value?new Intl.DateTimeFormat('es-MX',{timeZone:WA_REVIEW_TIME_ZONE,dateStyle:'short',timeStyle:'medium',hourCycle:'h23'}).format(new Date(value)):'Pendiente';
export function waParseDate(value:string):string|null{
 const literal=waNormalize(value).replace(/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)[,\s]+/,'');
 const numeric=literal.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)??literal.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 const months:Record<string,number>={enero:1,ene:1,febrero:2,feb:2,marzo:3,mar:3,abril:4,abr:4,mayo:5,may:5,junio:6,jun:6,julio:7,jul:7,agosto:8,ago:8,septiembre:9,setiembre:9,sept:9,sep:9,octubre:10,oct:10,noviembre:11,nov:11,diciembre:12,dic:12};
 const written=literal.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?\s+(?:(?:de|del)\s+)?(\d{4})$/);
 let year:string,month:string,day:string;
 if(numeric){[year,month,day]=numeric[1].length===4?[numeric[1],numeric[2],numeric[3]]:[numeric[3],numeric[2],numeric[1]];}
 else if(written&&months[written[2]]){[year,month,day]=[written[3],String(months[written[2]]),written[1]];}
 else return null;
 const iso=`${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
 const time=Date.parse(iso+'T00:00:00Z');return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===iso?iso:null;
}
export function waDateIsCited(value:string,quote:string){
 const date=waParseDate(value);if(!date)return false;
 const dates=quote.match(/\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{1,2}\s+(?:de\s+)?(?:enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|setiembre|sept|sep|octubre|oct|noviembre|nov|diciembre|dic)\.?\s+(?:(?:de|del)\s+)?\d{4})\b/gi)??[];
 return dates.some(literal=>waParseDate(literal)===date);
}
