jest.mock('../src/lib/googlePlaces',()=>({}));
jest.mock('../src/lib/googleVision',()=>({}));
jest.mock('../src/utils/socialProviders',()=>({}));
jest.mock('@google-cloud/vertexai',()=>({VertexAI:jest.fn()}));
jest.mock('../src/lib/geminiEnv',()=>({}));
jest.mock('../src/lib/providers/geoNormalizer',()=>({}));
import {GoogleProvider} from '../src/lib/providers/googleProvider';
import {convertDossierAddress,loadDossierAddress,saveDossierAddress} from '../src/lib/pandillasDossierAddressActions';
import {readFileSync} from 'fs';
import {spawn} from 'child_process';
import {join} from 'path';
import {tmpdir} from 'os';
import * as ts from 'typescript';

test('normal server actions cannot query, save or recover institutional addresses',async()=>{
  const request=jest.spyOn(global,'fetch').mockRejectedValue(new Error('NETWORK_FORBIDDEN'));
  try {
    expect(await convertDossierAddress({municipality:'Ficticio',neighborhood:'Ficticia',street:'Prueba',exteriorNumber:'0'})).toMatchObject({status:'ERROR',code:'EXTERNAL_REQUEST_NOT_AUTHORIZED'});
    await expect(loadDossierAddress('synthetic')).rejects.toThrow('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
    await expect(saveDossierAddress('synthetic',{})).rejects.toThrow('DOSSIER_ADDRESS_STORAGE_NOT_ACTIVATED');
    expect(request).not.toHaveBeenCalled();
  }finally{request.mockRestore();}
});
test('capture integration preserves legacy inputs and does not assign synthetic coordinates to MASTER',()=>{
  const ui=readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
  expect(ui).toContain('<DossierAddressEditor');expect(ui).toContain('value={tempMember.domicilioConocido}');
  expect(ui).toContain('value={tempGeoLat}');expect(ui).toContain('value={tempGeoLng}');
  expect(ui).not.toMatch(/DossierAddressEditor[^>]+on.*setTempGeo/);
});
test('Chrome synthetic capture, provider conversion, explicit review, storage and reopening',async()=>{
  const compiled=ts.transpileModule(readFileSync('src/modules/pandillas/components/DossierAddressEditor.tsx','utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
  const store=new Map<string,any>();let mode='EXACT',saves=0,queries=0;
  const originalKey=process.env.GOOGLE_MAPS_API_KEY,originalEnabled=process.env.ENABLE_GOOGLE;
  process.env.GOOGLE_MAPS_API_KEY='synthetic-key';delete process.env.ENABLE_GOOGLE;
  const request=jest.spyOn(global,'fetch').mockImplementation(async()=>{throw new Error('NETWORK_FORBIDDEN');});
  const log=jest.spyOn(console,'log').mockImplementation(()=>{}),error=jest.spyOn(console,'error').mockImplementation(()=>{});
  const screenshot=join(tmpdir(),'pandillas-r5-3b-address-form.png'),mapScreenshot=join(tmpdir(),'pandillas-r5-3b-address-map.png');
  const script=String.raw`
   const puppeteer=require('puppeteer-core'),path=require('path'),assert=require('node:assert/strict');
   let input='';const pending=new Map();let sequence=0;process.on('message',m=>{const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(new Error(m.error)):p.resolve(m.value);}});
   const rpc=(action,args=[])=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});process.send({id,action,args});});
   process.stdin.on('data',c=>input+=c);process.stdin.on('end',async()=>{let browser;try{
    browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox','--disable-gpu']});
    const page=await browser.newPage();await page.setViewport({width:1000,height:850});
    await page.setRequestInterception(true);page.on('request',r=>r.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.exposeFunction('syntheticRpc',rpc);
    await page.addScriptTag({path:path.join(path.dirname(require.resolve('react/package.json')),'umd/react.development.js')});
    await page.addScriptTag({path:path.join(path.dirname(require.resolve('react-dom/package.json')),'umd/react-dom.development.js')});
    await page.evaluate(code=>{
     window.process={env:{NODE_ENV:'test'}};const React=window.React,module={exports:{}};
     new Function('require','module','exports',code)(name=>name==='react'?React:{
       convertDossierAddress:address=>window.syntheticRpc('convert',[address]),loadDossierAddress:scope=>window.syntheticRpc('load',[scope]),
       saveDossierAddress:(scope,snapshot)=>window.syntheticRpc('save',[scope,snapshot])},module,module.exports);
     const container=document.createElement('main');document.body.appendChild(container);
     window.mount=()=>{window.root=ReactDOM.createRoot(container);window.root.render(React.createElement(module.exports.DossierAddressEditor,{scope:'synthetic-member'}));};
     window.unmount=()=>window.root.unmount();window.mount();
    },input);
    await page.addStyleTag({content:'body{font:16px Arial;background:#f1f5f9;padding:24px;color:#172033}section{border:1px solid #94a3b8;border-radius:12px;padding:20px;max-width:850px}input,select{display:block;margin:8px 0;padding:8px}button{margin:12px 10px 12px 0;padding:10px}div[role=dialog]{position:fixed;inset:20px;background:white;border:2px solid #64748b;padding:24px}input{color:transparent!important;text-shadow:none!important}'});
    const click=async text=>{await page.evaluate(t=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent===t);if(!b||b.disabled)throw new Error('BUTTON_NOT_READY');b.click();},text);};
    const wait=async text=>page.waitForFunction(t=>document.body.textContent.includes(t),{},text);
    await page.waitForSelector('input[aria-label="Municipio"]');
    await click('CONVERTIR A COORDENADAS');await wait('Complete los cuatro campos');
    for(const [label,value] of [['Municipio','Municipio Ficticio'],['Colonia','Colonia Sintética'],['Calle','Calle de Prueba'],['Número de casa','123']])await page.type('input[aria-label="'+label+'"]',value);
    await click('CONVERTIR A COORDENADAS');await wait('Propuesta de coincidencia exacta');
    assert.equal(await page.$eval('button',()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='VISUALIZAR').disabled),true);
    await page.select('select[aria-label="Candidato"]','0');await click('VISUALIZAR');await page.waitForSelector('[role=dialog]');
    assert.ok(await page.$('svg[aria-label="Pin ficticio de la propuesta"] circle'));
    await page.screenshot({path:process.argv[2],fullPage:true});
    await click('ACEPTAR UBICACIÓN');await wait('CONFIRMADA SÓLO EN PRUEBA');
    assert.equal(await page.$('[role=dialog]'),null);assert.equal(await page.$eval('input[aria-label="Calle"]',n=>n.value),'Calle de Prueba');
    assert.ok((await page.$eval('output',n=>n.textContent)).includes('21.5'));
    await page.evaluate(()=>{window.unmount();window.mount();});await wait('CONFIRMADA SÓLO EN PRUEBA');
    assert.equal(await page.$eval('input[aria-label="Número de casa"]',n=>n.value),'123');
    await page.screenshot({path:process.argv[1],fullPage:true});
    await page.type('input[aria-label="Número de casa"]','4');await wait('Ubicación anterior invalidada');assert.equal(await page.$('output'),null);
    await rpc('mode',['APPROXIMATE']);await click('CONVERTIR A COORDENADAS');await wait('Coincidencia aproximada');
    await page.select('select[aria-label="Candidato"]','0');await click('VISUALIZAR');await click('ACEPTAR UBICACIÓN');await wait('CONFIRMADA SÓLO EN PRUEBA');
    assert.ok((await page.$eval('output',n=>n.textContent)).includes('GEOMETRIC_CENTER'));
    await rpc('mode',['AMBIGUOUS']);await click('CONVERTIR A COORDENADAS');await wait('Varias coincidencias');
    assert.equal(await page.$eval('select[aria-label="Candidato"]',n=>n.value),'');
    await page.select('select[aria-label="Candidato"]','1');await click('VISUALIZAR');await click('CANCELAR');assert.equal(await page.$('[role=dialog]'),null);
    await rpc('mode',['NOT_FOUND']);await click('CONVERTIR A COORDENADAS');await wait('Sin resultados.');assert.equal(await page.$('select'),null);
    await rpc('mode',['DENIED']);await click('CONVERTIR A COORDENADAS');await wait('Conversión no autorizada');
    await rpc('mode',['INVALID']);await click('CONVERTIR A COORDENADAS');await wait('coordenadas no verificables');
    await rpc('mode',['EXACT']);await click('CONVERTIR A COORDENADAS');await wait('Propuesta de coincidencia exacta');
    await page.select('select[aria-label="Candidato"]','0');await click('VISUALIZAR');await rpc('mode',['SAVE_DENIED']);
    await click('ACEPTAR UBICACIÓN');await wait('Guardado sintético rechazado');assert.ok(await page.$('[role=dialog]'));
    assert.equal(await page.$eval('output',n=>n.textContent.includes('GEOMETRIC_CENTER')),true);
    assert.deepEqual(errors,[]);process.send({id:'evidence',action:'evidence'});
   }catch(e){console.error(e);process.exitCode=1;}finally{if(browser)await browser.close();if(process.connected)process.disconnect();}});
  `;
  try {
    await new Promise<void>((resolve,reject)=>{
      const child=spawn(process.execPath,['-e',script,screenshot,mapScreenshot],{stdio:['pipe','pipe','pipe','ipc'],timeout:80000});
      let diagnostic='';child.stderr!.on('data',c=>diagnostic+=c);
      child.on('message',async(message:any)=>{if(message.action==='evidence')return;
        try{let value:any;
          if(message.action==='mode'){mode=message.args[0];value=true;}
          else if(message.action==='load')value=structuredClone(store.get(message.args[0])??null);
          else if(message.action==='save'){
            if(mode==='SAVE_DENIED')throw new Error('SYNTHETIC_WRITE_DENIED');
            store.set(message.args[0],structuredClone(message.args[1]));saves++;value=true;
          }else if(message.action==='convert'){
            const address=message.args[0];expect(Object.keys(address).sort()).toEqual(['exteriorNumber','municipality','neighborhood','street']);
            if(mode==='DENIED')value={status:'ERROR',code:'EXTERNAL_REQUEST_NOT_AUTHORIZED',candidates:[]};
            else if(mode==='INVALID')value={status:'EXACT',candidates:[{placeId:'invalid',latitude:null,longitude:0}],requiresHumanReview:true};
            else{
              queries++;const components=[['street_number',address.exteriorNumber],['route',address.street],['neighborhood',address.neighborhood],['locality',address.municipality],['country','México']].map(([type,name])=>({long_name:name,short_name:type==='country'?'MX':name,types:[type]}));
              const candidate={place_id:'synthetic-place',formatted_address:'Respuesta ficticia',types:['street_address'],address_components:components,
                geometry:{location:{lat:21.5,lng:-102.1},location_type:mode==='APPROXIMATE'?'GEOMETRIC_CENTER':'ROOFTOP'}};
              request.mockResolvedValue({ok:true,json:async()=>({status:mode==='NOT_FOUND'?'ZERO_RESULTS':'OK',results:mode==='NOT_FOUND'?[]:mode==='AMBIGUOUS'?[candidate,{...candidate,place_id:'synthetic-second'}]:[candidate]})} as Response);
              value=await new GoogleProvider().geocodeAddress(address,{externalRequestAuthorized:true});
            }
          }else throw new Error('TEST_OPERATION_INVALID');
          child.send!({id:message.id,value});
        }catch{child.send!({id:message.id,error:'SYNTHETIC_REQUEST_REJECTED'});}
      });
      child.stdin!.end(compiled);child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(diagnostic)));
    });
    expect(saves).toBe(2);expect(queries).toBe(5);
    const saved=store.get('synthetic-member');expect(saved.status).toBe('CONFIRMED_SYNTHETIC');
    expect(saved.confirmed.precision).toBe('GEOMETRIC_CENTER');expect(saved.history).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();expect(error).not.toHaveBeenCalled();
  }finally{request.mockRestore();log.mockRestore();error.mockRestore();
    if(originalKey===undefined)delete process.env.GOOGLE_MAPS_API_KEY;else process.env.GOOGLE_MAPS_API_KEY=originalKey;
    if(originalEnabled===undefined)delete process.env.ENABLE_GOOGLE;else process.env.ENABLE_GOOGLE=originalEnabled;}
  console.info('SYNTHETIC_FORM_EVIDENCE='+screenshot);console.info('SYNTHETIC_MAP_EVIDENCE='+mapScreenshot);
},100000);
