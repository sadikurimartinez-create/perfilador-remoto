jest.mock('server-only',()=>({}),{virtual:true});
jest.mock('@/lib/firebaseAdmin',()=>({getInstitutionalAdminDb:jest.fn(),getInstitutionalAdminBucket:jest.fn()}));
jest.mock('../src/services/perfiladorWa5V1Integration',()=>({readAcceptedPerfiladorWa5V1Private:jest.fn()}));
jest.mock('../src/services/institutionalReportSourceService',()=>({resolveAuthorizedInstitutionalReportSource:jest.fn()}));
import {getInstitutionalAdminDb} from '../src/lib/firebaseAdmin';
import {readAcceptedPerfiladorWa5V1Private} from '../src/services/perfiladorWa5V1Integration';
import {generatePerfiladorWa5V1Products} from '../src/services/perfiladorWa5V1ProductPackage';

const input={projectId:'case-1',session:'session',analysisRef:'00000000-0000-4000-8000-000000000001',classification:'Restringido',audience:'Unidad emisora'};
const acceptance={schema:'WA5_V1_EDITION_ACCEPTANCE_V1',status:'ACCEPTED',analysisRef:input.analysisRef,
  classification:input.classification,audience:input.audience,acceptedAt:'2026-12-10T12:00:00.000Z'};
const db=getInstitutionalAdminDb as jest.Mock;
const read=readAcceptedPerfiladorWa5V1Private as jest.Mock;

describe('WA5 V1, compuertas antes del render A/B',()=>{
  beforeEach(()=>{jest.resetAllMocks();});
  test('sin aceptación editorial no invoca el lector de originales',async()=>{
    db.mockReturnValue({doc:()=>({get:async()=>({data:()=>undefined})})});
    await expect(generatePerfiladorWa5V1Products(input)).rejects.toThrow('WA5_V1_EDITION_ACCEPTANCE_REQUIRED');
    expect(read).not.toHaveBeenCalled();
  });
  test('tasking obsoleto detiene antes de renderizar o escribir archivos',async()=>{
    db.mockReturnValue({doc:()=>({get:async()=>({data:()=>acceptance})})});
    read.mockRejectedValue(Error('WA5_V1_TASKING_CHANGED'));
    await expect(generatePerfiladorWa5V1Products(input)).rejects.toThrow('WA5_V1_TASKING_CHANGED');
  });
});
