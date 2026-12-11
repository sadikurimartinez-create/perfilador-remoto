/** Original Perfilador checkbox catalogue. Groups describe source labels, never
 * an independent confirmation that a crime occurred. */
export const PERFILADOR_CRIME_CATEGORIES=[
 {id:'homicidios',label:'Homicidios y Feminicidios'},
 {id:'fraude_extorsion',label:'Fraude y Extorsión'},
 {id:'robo_persona',label:'Robo a Persona / Transeúnte'},
 {id:'robo_casa',label:'Robo a Casa Habitación'},
 {id:'robo_negocio',label:'Robo a Negocio'},
 {id:'robo_vehicular',label:'Robo Vehicular'},
 {id:'robo_motocicleta',label:'Robo de Motocicleta'},
 {id:'robo_transporte',label:'Robo a Transporte Público'},
 {id:'cristalazo_autopartes',label:'Cristalazo y Autopartes'},
 {id:'otros',label:'Otros Delitos'}
] as const;
export type PerfiladorCrimeCategory=typeof PERFILADOR_CRIME_CATEGORIES[number]['id'];
export const PERFILADOR_ALL_TIME_CRIMES_POLICY='PERFILADOR_ALL_TIME_CRIMES_V1';
export const PERFILADOR_CRIME_RULES:Array<{id:PerfiladorCrimeCategory;pattern:string}>=[
 {id:'homicidios',pattern:'homicid|feminicid'},
 {id:'fraude_extorsion',pattern:'fraude|extorsi'},
 {id:'cristalazo_autopartes',pattern:'cristalazo|autopart|robo.*interior.*vehicul'},
 {id:'robo_motocicleta',pattern:'robo.*motocicl'},
 {id:'robo_casa',pattern:'robo.*(casa|habitacion|domicil)'},
 {id:'robo_negocio',pattern:'robo.*(negocio|comerc|establecimiento)'},
 {id:'robo_transporte',pattern:'robo.*transporte'},
 {id:'robo_vehicular',pattern:'robo.*(vehicul|automotor|automovil)'},
 {id:'robo_persona',pattern:'robo.*(persona|transeunte|peaton)'}
];
export function validPerfiladorCrimeSelection(value:unknown):value is PerfiladorCrimeCategory[]{return Array.isArray(value)&&value.length>0&&value.length<=10&&new Set(value).size===value.length&&value.every(id=>PERFILADOR_CRIME_CATEGORIES.some(c=>c.id===id));}
export function classifyPerfiladorCrimeLabel(value:string):PerfiladorCrimeCategory{const normalized=value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return PERFILADOR_CRIME_RULES.find(r=>new RegExp(r.pattern).test(normalized))?.id??'otros';}
