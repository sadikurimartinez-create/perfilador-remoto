jest.mock('server-only',()=>({}),{virtual:true});
const fs=require('fs') as typeof import('fs');
import {serverDocumentEmblems} from '../src/services/documentPresentationAssets';
const {verifyReportRuntime}=require('../scripts/verify-perfilador-report-runtime.cjs');
test('an institutional deployment missing the font raises the same resource failure before model preparation',async()=>{
 const read=fs.readFileSync,spy=jest.spyOn(fs,'readFileSync').mockImplementation(((file:any,...args:any[])=>{if(String(file).includes('LiberationSans-'))throw Object.assign(Error('ENOENT'),{code:'ENOENT'});return (read as any)(file,...args);}) as any);
 try{await expect(serverDocumentEmblems('Per','Reservado')).rejects.toMatchObject({code:'ENOENT'});}finally{spy.mockRestore();}
});
test('the real Perfilador template loads its three emblems and classification watermark',async()=>{const result=await serverDocumentEmblems('Per','Reservado');for(const key of ['sspe','ceipol','module','watermark'] as const)expect(result[key]!.byteLength).toBeGreaterThan(100);});
test('release verification blocks a trace with public logos but no fonts',()=>{const logos=['public/logos/logo-ssp.png','public/logos/logo-ceipol.png','public/logos/perfilador.png'];expect(()=>verifyReportRuntime(logos)).toThrow('PERFILADOR_REPORT_RUNTIME_ASSET_MISSING');expect(()=>verifyReportRuntime([...logos,'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf','node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf'])).not.toThrow();});
