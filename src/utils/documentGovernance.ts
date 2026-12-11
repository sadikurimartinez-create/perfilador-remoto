import type {DocumentClassificationReview} from './documentClassificationReview';
export const DOCUMENT_MODULES={Min:'Minería',Per:'Perfilador',Pan:'Pandillas',Inu:'Inundaciones',Geo:'Geointeligencia'} as const;
export type DocumentModule=keyof typeof DOCUMENT_MODULES;
export const ACCESS_CLASSIFICATIONS=['Ultrasecreto','Secreto','Reservado','Confidencial','Restringido'] as const;
export type AccessClassification=typeof ACCESS_CLASSIFICATIONS[number];
export const ACCESS_CLASSIFICATION_DESCRIPTIONS:Record<AccessClassification,string>={
 Ultrasecreto:'Información de máxima sensibilidad. Su divulgación puede causar daños de extrema gravedad a personas, operaciones o a la seguridad institucional. Acceso excepcional y expresamente autorizado.',
 Secreto:'Información de muy alta sensibilidad. Su divulgación puede comprometer gravemente investigaciones, operaciones o la seguridad de las personas. Acceso limitado al personal expresamente autorizado.',
 Reservado:'Información cuya divulgación puede afectar una investigación, una operación o un proceso institucional en curso. Acceso limitado a quienes intervienen directamente en su atención.',
 Confidencial:'Información privada o sensible, incluidos datos personales. Acceso exclusivo al personal autorizado que la necesita para cumplir sus funciones.',
 Restringido:'Información de circulación interna controlada. Su consulta y distribución se limitan al personal o a las áreas autorizadas para el propósito del informe.',
};
export const DOCUMENT_GOVERNANCE_POLICY='UNIFIED_DOCUMENT_IDENTITY_V1';
export type DocumentGovernance={policy:typeof DOCUMENT_GOVERNANCE_POLICY;folio:string;module:DocumentModule;initials:string;sequence:number;createdAt:string;issuedAt:string;version:number;classification:AccessClassification;authorId:string;authorName:string;requestId:string;classificationReview?:DocumentClassificationReview};
export type DocumentFolioIdentity=Pick<DocumentGovernance,'folio'|'module'|'initials'|'sequence'|'createdAt'|'authorId'|'authorName'>;
export function accessClassification(value:unknown):AccessClassification{
 if(typeof value!=='string')throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');
 const match=ACCESS_CLASSIFICATIONS.find(label=>label.toUpperCase()===value.trim().toUpperCase());
 if(!match)throw Error('DOCUMENT_CLASSIFICATION_REQUIRED');return match;
}
export function documentInitials(name:unknown,explicit?:unknown):string{
 const normalize=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(typeof explicit==='string'&&explicit.trim()){const value=normalize(explicit.trim());if(!/^[A-Z]{2,8}$/.test(value))throw Error('DOCUMENT_INITIALS_REQUIRED');return value;}
 if(typeof name!=='string'||!name.trim())throw Error('DOCUMENT_INITIALS_REQUIRED');
 const parts=normalize(name).match(/[A-Z]+/g)?.filter(part=>!['DE','DEL','LA','LAS','LOS','Y'].includes(part))??[];
 const value=parts.map(part=>part[0]).join('');if(!/^[A-Z]{2,8}$/.test(value))throw Error('DOCUMENT_INITIALS_REQUIRED');return value;
}
export function documentDay(value:string|Date):string{
 const date=new Date(value);if(!Number.isFinite(date.getTime()))throw Error('DOCUMENT_DATE_INVALID');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Mexico_City',day:'2-digit',month:'2-digit',year:'2-digit'}).formatToParts(date);
 return ['day','month','year'].map(type=>parts.find(part=>part.type===type)!.value).join('');
}
export function documentFolio(initials:string,date:string|Date,sequence:number,module:DocumentModule):string{
 if(!Object.hasOwn(DOCUMENT_MODULES,module)||!Number.isSafeInteger(sequence)||sequence<1)throw Error('DOCUMENT_IDENTITY_INVALID');
 return `${documentInitials('',initials)}-${documentDay(date)}-${String(sequence).padStart(2,'0')}-${module}`;
}
export function documentVersionLabel(version:number):string{if(!Number.isSafeInteger(version)||version<1)throw Error('DOCUMENT_VERSION_INVALID');return `v.${version}`;}
export function documentVersionId(identity:Pick<DocumentGovernance,'folio'|'version'>):string{return `${identity.folio}-${documentVersionLabel(identity.version)}`;}
export function assertDocumentGovernance(value:unknown):asserts value is DocumentGovernance{
 const v=value as DocumentGovernance;
 if(!v||v.policy!==DOCUMENT_GOVERNANCE_POLICY||v.folio!==documentFolio(v.initials,v.createdAt,v.sequence,v.module)||accessClassification(v.classification)!==v.classification||!v.authorId||typeof v.authorName!=='string'||!v.authorName.trim()||!v.requestId||!Number.isFinite(Date.parse(v.issuedAt)))throw Error('DOCUMENT_IDENTITY_INVALID');
 if(v.classificationReview&&(v.classificationReview.validatedBy!==v.authorId||v.classificationReview.finalClassification!==v.classification||typeof v.classificationReview.finalReason!=='string'||v.classificationReview.finalReason.length>600||v.classificationReview.finalReason.trim().length<10))throw Error('DOCUMENT_CLASSIFICATION_REVIEW_INVALID');
 documentVersionLabel(v.version);
}

export function documentClassificationExplanation(g:DocumentGovernance):string{return g.classificationReview?'Justificación de la clasificación: '+g.classificationReview.finalReason:ACCESS_CLASSIFICATION_DESCRIPTIONS[g.classification];}
