jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('@/lib/firebaseAdmin', () => ({ getInstitutionalAdminDb: jest.fn(), getInstitutionalAdminBucket: jest.fn() }));
jest.mock('@/utils/multisourceAnalyticalProjection', () => ({ assertMultisourcePackage: jest.fn() }));
import { acceptPerfiladorWa5V1, executePerfiladorWa5V1Integration } from '../src/services/perfiladorWa5V1Integration';
import { renderWa5PortableProduct } from '../src/services/perfiladorWa5PortableRenderer';
import { PDFDocument } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import type { Product } from '../src/types/doctrinalProductPackage';

const empty = { bundle: { curated_evidence: [] }, source_ledger: [{ source: 'WA5', state: 'ACQUIRED' }], intelligence_gaps: [], technical_registry_ref: 'multisource-registry:1' } as any;
describe('WA5 V1, fallos del recorrido producto', () => {
  test('no se acepta un análisis desde un borrador ni sin confirmación humana expresa', async () => {
    await expect(acceptPerfiladorWa5V1({ projectId: 'p', session: 's', analysisRef: '00000000-0000-4000-8000-000000000001',
      classification: 'Reservado', audience: 'Unidad', confirm: false })).rejects.toThrow('WA5_V1_ACCEPTANCE_INVALID');
  });
  test.each([
    ['WA5_TASKING_CHANGED', 'TASKING_CHANGED'],
    ['WA5_GEOGRAPHY_CHANGED', 'GEOGRAPHY_CHANGED'],
    ['WA5_ACCESS_REVOKED', 'ACCESS_DENIED'],
    ['WA5_NOT_CONFIGURED', 'NOT_CONFIGURED'],
    ['MULTISOURCE_BACKING_OR_DELIVERY_FAILED', 'BACKING_UNAVAILABLE'],
    ['HTTP_500', 'API_UNAVAILABLE'],
  ])('%s se comunica como %s sin afirmar ausencia', async (failure, expected) => {
    const result = await executePerfiladorWa5V1Integration({ checkpoint: async () => {}, curate: async () => { throw Error(failure); },
      exploit: async () => { throw Error('EXPLOITATION_SHOULD_NOT_RUN'); } });
    expect(result).toMatchObject({ status: 'GAP', code: expected, analysisRef: null, backingRef: null });
    expect(result.message).toMatch(/no|requiere|indeterminado|permite/i);
  });
  test('una fuente recibida sin admisión local no se convierte en análisis aceptado', async () => {
    const exploit = jest.fn();
    const result = await executePerfiladorWa5V1Integration({ checkpoint: async () => {}, curate: async () => ({ packet: empty }), exploit });
    expect(result).toMatchObject({ status: 'GAP', code: 'NO_ADMITTED_WA_EVIDENCE' });
    expect(exploit).not.toHaveBeenCalled();
  });
});

describe('WA5 V1, render A/B portátil y frontera de custodia', () => {
  const identity={institution:'CEIPOL',folio:'WA5-TEST-01',date:'2026-12-10',author:'Revisor',classification:'Restringido' as const,handling:4,audience:'Unidad emisora'};
  const binding={project:'expediente',analysis:'00000000-0000-4000-8000-000000000001',version:1,tasking:'t',taskingVersion:1,geography:'g',geographyVersion:1};
  async function sample(){
    const canvas=createCanvas(80,50),ctx=canvas.getContext('2d');ctx.fillStyle='#274e73';ctx.fillRect(0,0,80,50);
    const png=Buffer.from(await canvas.encode('png')).toString('base64');
    const pages=Array.from({length:8},(_,i)=>({title:`Sección ${i+1}`,lines:[`Lectura sustentada número ${i+1}. Fuente WA5 no validada.`],
      visuals:i===1?[{kind:'RECTOR' as const,png,caption:'Mapa esquemático autorizado',nodes:['1 Punto canónico'],derivativeApproved:true}]:[]}));
    return {kind:'A' as const,binding,identity,pages} satisfies Product;
  }
  test('genera Word y PDF A en Node, con ocho páginas PDF físicas y bytes distintos',async()=>{
    const result=await renderWa5PortableProduct(await sample());
    expect(result.state).toBe('READY');expect(result.word.subarray(0,2).toString()).toBe('PK');
    expect(result.pdf.subarray(0,4).toString()).toBe('%PDF');
    expect((await PDFDocument.load(result.pdf)).getPageCount()).toBe(8);
    expect(result.layout.rectorPage).toBe(2);
  });
  test('A rechaza PII y contenido de respaldo; B conserva originales bajo custodia',async()=>{
    const product=await sample();product.pages[2].lines=['Llamar al 4491234567'];
    await expect(renderWa5PortableProduct(product)).rejects.toThrow('WA5_V1_EXECUTIVE_PRIVATE_CONTENT');
    const b={...product,kind:'B' as const,pages:[{title:'Custodia',lines:['Texto original 4491234567; SHA-256 bajo custodia'],visuals:[]}]};
    const result=await renderWa5PortableProduct(b);
    expect(result.state).toBe('READY');expect((await PDFDocument.load(result.pdf)).getPageCount()).toBe(1);
  });
  test('rechaza ejecutivo de siete páginas sin rellenar',async()=>{
    const product=await sample();product.pages.pop();
    const result=await renderWa5PortableProduct(product);
    expect(result.state).toBe('EDITORIAL_INSUFFICIENCY');expect(result.word).toHaveLength(0);
  });
});
