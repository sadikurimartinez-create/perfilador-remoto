jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('@/lib/firebaseAdmin', () => ({ getInstitutionalAdminDb: jest.fn(), getInstitutionalAdminBucket: jest.fn() }));
jest.mock('@/utils/multisourceAnalyticalProjection', () => ({ assertMultisourcePackage: jest.fn() }));
import { executePerfiladorWa5V1Integration, projectWa5V1PromptContext } from '../src/services/perfiladorWa5V1Integration';

const row = (summary = 'Reporte de acceso') => ({ source: 'WA5', source_class: 'REPORTE_OPERATIVO_WA_NO_VALIDADO',
  review_state: 'REVIEWED', evidence_ref: 'WA5:report-1', category: 'Acceso', occurred_on: '2026-11-01',
  summary, handling_code: 4 });
const packet = (evidence: unknown[] = [row()], gaps: unknown[] = []) => ({
  schema: 'MULTISOURCE_ANALYTICAL_PACKAGE_V1', bundle: { curated_evidence: evidence },
  source_ledger: [{ source: 'WA5', state: 'ACQUIRED' }], intelligence_gaps: gaps,
  technical_registry_ref: 'multisource-registry:00000000-0000-4000-8000-000000000001',
});
const output = () => ({ review_status: 'PENDING', nivel_confianza: { level: 'MEDIO', reason: 'Independencia no acreditada' },
  dictamen_ejecutivo: 'Verificar acceso', schema: 'EXPLOITATION_OUTPUT_V1', premisas_e_inferencias: [],
  hipotesis_evaluadas: [], recomendaciones: { policial: [], situacional: [], interinstitucional: [] } });

describe('Perfilador WA5 V1, frontera de explotación', () => {
  test('sin evaluación local no invoca IA y conserva brecha explícita', async () => {
    const exploit = jest.fn();
    const result = await executePerfiladorWa5V1Integration({ checkpoint: async () => {},
      curate: async () => ({ packet: packet([], [{ source: 'WA5', code: 'EVALUATION_PENDING' }]) as any }), exploit });
    expect(result).toMatchObject({ status: 'GAP', code: 'EVALUATION_PENDING', analysisRef: null });
    expect(exploit).not.toHaveBeenCalled();
  });
  test('un solo paquete y una sola explotación; salida pendiente y respaldo por referencia', async () => {
    const curate = jest.fn(async () => ({ packet: packet() as any }));
    const exploit = jest.fn(async () => ({ id: 'analysis-v1', output: output() as any }));
    const result = await executePerfiladorWa5V1Integration({ checkpoint: async () => {}, curate, exploit });
    expect(curate).toHaveBeenCalledTimes(1); expect(exploit).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: 'PENDING_HUMAN_ACCEPTANCE', analysisRef: 'analysis-v1', waEvidenceCount: 1 });
    expect(JSON.stringify(result)).not.toMatch(/doc_b|original_text|[a-f0-9]{64}/i);
  });
  test('ALTO sin independencia acreditada se bloquea', async () => {
    const result = await executePerfiladorWa5V1Integration({ checkpoint: async () => {}, curate: async () => ({ packet: packet() as any }),
      exploit: async () => ({ id: 'analysis-v1', output: { ...output(), nivel_confianza: { level: 'ALTO', reason: 'Reenvío' } } as any }) });
    expect(result).toMatchObject({ status: 'GAP', code: 'ANALYSIS_UNAVAILABLE' });
  });
  test('texto de presentación consolida un reenvío y redacta identificadores', () => {
    const text = projectWa5V1PromptContext(packet([row('Llamar al 4491234567 a las 14:30'), row('Llamar al 4491234567 a las 14:30')]) as any);
    expect(text.match(/Referencia WA5:/g)).toHaveLength(1);
    expect(text).not.toContain('4491234567');
    expect(text).not.toContain('14:30');
    expect(text).toContain('REPORTE_OPERATIVO_WA_NO_VALIDADO');
  });
});
