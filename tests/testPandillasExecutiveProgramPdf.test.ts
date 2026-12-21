import {createExecutiveSheetPdf} from '../src/modules/pandillas/executiveSheetPdf';
import {inflateSync} from 'node:zlib';
const gang:any={id:'synthetic',nombre:'PRUEBA TECNICA - DATOS SINTETICOS',zonaInfluencia:'Referencia de prueba',integrantes:[]};
const programs=Array.from({length:5},(_,i)=>({id:'registered-'+i,name:'TestProgram'+i,institution:'TestAuthority'+i,reason:'Atención preventiva voluntaria para valoración humana.'}));
test('the real PDF renderer preserves all five registered programs on a letter-landscape sheet',()=>{
 const doc=createExecutiveSheetPdf(gang,{programs,photos:[],map:null,mapNotes:[]}),pdf=doc.output();
 const streams=[...pdf.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(match=>inflateSync(Buffer.from(match[1],'latin1')).toString('latin1')).join('\n');
 expect(pdf.startsWith('%PDF-')).toBe(true);for(const program of programs){expect(streams).toContain(program.name);expect(streams).toContain(program.institution);}expect(doc.internal.pageSize.getWidth()).toBeCloseTo(279.4,1);expect(doc.internal.pageSize.getHeight()).toBeCloseTo(215.9,1);
});
test('the PDF cannot be generated with missing or duplicate program identities',()=>{
 expect(()=>createExecutiveSheetPdf(gang,{programs:programs.slice(0,4),photos:[],map:null,mapNotes:[]})).toThrow('EXECUTIVE_PROGRAMS_INVALID');expect(()=>createExecutiveSheetPdf(gang,{programs:[...programs.slice(0,4),programs[0]],photos:[],map:null,mapNotes:[]})).toThrow('EXECUTIVE_PROGRAMS_INVALID');
});
