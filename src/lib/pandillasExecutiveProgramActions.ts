'use server';
import {cookies} from 'next/headers';
import {createHash} from 'crypto';
import {readInstitutionalExecutiveGang} from './institutionalPandillasReadActions';
import {type ExecutiveProgramSuggestions,EXECUTIVE_PROGRAM_FAILURE_CODES} from '@/modules/pandillas/executivePrograms';
import {executiveGangText} from '@/modules/pandillas/executiveSheet';
import {analyzeExecutiveProgramProfile} from '@/services/pandillasExecutiveProgramAnalysis';
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function context(gangId:string){
 const gang=await readInstitutionalExecutiveGang(gangId);if(!gang?.projectId)throw Error('EXECUTIVE_SHEET_DENIED');
 const token=(await cookies()).get('ceipol_session')?.value;
 const catalog=await (await import('@/services/pandillasExecutivePanelService')).createExecutivePanelService().eligible(token);
 const programs=catalog.programs;
 return {gang,programs,fingerprint:hash({gang,catalog:catalog.fingerprint,programs})};
}
export async function verifyExecutiveProgramSuggestions(gangId:string,fingerprint:string){try{return (await context(gangId)).fingerprint===fingerprint;}catch{return false;}}
async function generate(gangId:string):Promise<ExecutiveProgramSuggestions>{
 const source=await context(gangId);if(source.programs.length<5)throw Error('EXECUTIVE_PROGRAMS_INSUFFICIENT:'+source.programs.length);
 const checkpoint=async()=>{if((await context(gangId)).fingerprint!==source.fingerprint)throw Error('EXECUTIVE_SHEET_CHANGED');};
 const g=source.gang,ages=g.integrantes.map(m=>Number(m.edad)).filter((n,i)=>(typeof g.integrantes[i].edad==='number'||typeof g.integrantes[i].edad==='string')&&g.integrantes[i].edad!=null&&String(g.integrantes[i].edad).trim()!==''&&Number.isFinite(n)&&n>=0&&n<=120);
 const profile={integrantes:g.integrantes.length,menoresDeEdad:ages.filter(a=>a<18).length,adultosConEdadRegistrada:ages.filter(a=>a>=18).length,edadesSinDato:g.integrantes.length-ages.length,colonias:g.coloniasAsociadas,municipios:g.municipiosAsociados,ilicitosRegistrados:g.ilicitos,drogasRegistradas:g.drogasConsumidas,contexto:g.resumenInteligencia,modusOperandi:g.modusOperandi};
 const ficha={...profile,sintesisFicha:executiveGangText(g,true).map(row=>row.text),informacionRelevanteIntegrantes:g.integrantes.map(member=>({blancoPrioritario:member.blancoPrioritario===true,motivoPrioridad:member.motivoBlancoPrioritario||'',antecedentesRegistrados:member.antecedentes||'',detencionesRegistradas:member.detencionesPrevias||'',internamientosRegistrados:member.ingresosCentrosInternamiento||''}))};
 const {programs,model}=await analyzeExecutiveProgramProfile(ficha,source.programs,checkpoint);
 return {programs,catalogFingerprint:source.fingerprint,model,generatedAt:new Date().toISOString()};
}

export async function getExecutiveProgramSuggestions(gangId:string):Promise<{status:'OK';value:ExecutiveProgramSuggestions}|{status:'BLOCKED';code:string;available?:number}>{
 try{return {status:'OK',value:await generate(gangId)};}catch(error){
  const raw=error instanceof Error?error.message:'',sourceCode=/^[A-Z0-9_:]{1,120}$/.test(raw)?raw:'DEPENDENCY_UNAVAILABLE';
  let code=raw;if(['PROGRAMS_INVALID','EXECUTIVE_PANEL_CATALOG_INVALID'].includes(raw))code='EXECUTIVE_PROGRAMS_CATALOG_INVALID';
  else if(raw==='PROJECT_ACCESS_UNAUTHENTICATED')code='EXECUTIVE_PROGRAMS_AUTH_REQUIRED';
  else if(raw==='EXECUTIVE_PANEL_DENIED'||/^PROJECT_ACCESS_(DENIED|REVOKED|ROLE_UNSUPPORTED|IDENTITY_NOT_FOUND)$/.test(raw))code='EXECUTIVE_SHEET_DENIED';
  else if(raw==='EXECUTIVE_PANEL_CAPACITY')code='EXECUTIVE_PROGRAMS_CATALOG_CAPACITY';
  if(code.startsWith('EXECUTIVE_PROGRAMS_INSUFFICIENT:'))return {status:'BLOCKED',code:'EXECUTIVE_PROGRAMS_INSUFFICIENT',available:Number(code.split(':')[1])};
  if(![...EXECUTIVE_PROGRAM_FAILURE_CODES,'EXECUTIVE_SHEET_CHANGED','EXECUTIVE_SHEET_DENIED','EXECUTIVE_PROGRAMS_CATALOG_INVALID'].includes(code))code='EXECUTIVE_PROGRAMS_UNAVAILABLE';
  console.warn('EXECUTIVE_PROGRAM_PREPARATION_BLOCKED',JSON.stringify({code,sourceCode}));return {status:'BLOCKED',code};
 }
}
