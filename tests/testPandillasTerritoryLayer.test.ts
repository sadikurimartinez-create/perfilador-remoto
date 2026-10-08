import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawnSync } from 'child_process';
const originalEnvironment=process.env.NODE_ENV;
beforeAll(()=>{Object.assign(process.env,{NODE_ENV:'test'});});
afterAll(()=>{Object.assign(process.env,{NODE_ENV:originalEnvironment});});
jest.mock('@react-google-maps/api', () => ({ Polygon: ({ paths, options }: any) => {
  const d = paths.map((ring: any[]) => ring.map((p, i) => `${i ? 'L' : 'M'}${(p.lng + 10) * 10},${(10 - p.lat) * 10}`).join(' ') + ' Z').join(' ');
  return React.createElement('path', { d, fillRule: 'nonzero', fill: options.fillColor,
    fillOpacity: options.fillOpacity, stroke: options.strokeColor, 'data-rings': paths.length });
} }));
import type { SyntheticTerritoryShape, TerritoryGeometry } from '../src/modules/pandillas/components/PandillasTerritoryLayer';
import * as ts from 'typescript';
const compiled=ts.transpileModule(readFileSync('src/modules/pandillas/components/PandillasTerritoryLayer.tsx','utf8'),
  {compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
const isolatedModule={exports:{}};
new Function('require','module','exports',compiled)(require,isolatedModule,isolatedModule.exports);
const {PandillasTerritoryLayer,PandillasTerritoryLegend,territoryPaths,TERRITORY_SYMBOLS}=isolatedModule.exports as
  typeof import('../src/modules/pandillas/components/PandillasTerritoryLayer');
const outer: [number, number][] = [[0,0],[8,0],[8,8],[0,8],[0,0]];
const hole: [number, number][] = [[2,2],[4,2],[4,4],[2,4],[2,2]];
const island: [number, number][] = [[10,0],[14,0],[14,4],[10,4],[10,0]];
const geometry: TerritoryGeometry = { type: 'MultiPolygon', coordinates: [[outer,hole],[island]] };
const shape: SyntheticTerritoryShape = { associationId:'synthetic-1', masterGangId:'fictional-a',
  lifecycleStatus:'ACTIVE',categoryCode:'ORIGEN',source:'SYNTHETIC_TEST_ONLY',geometry };
const layer = (gangId: string, shapes = [shape]) => renderToStaticMarkup(React.createElement(PandillasTerritoryLayer,{gangId,syntheticShapes:shapes}));
test('preserves all multipolygon components and interior rings without mutating coordinates',()=>{
  const before=JSON.stringify(geometry),parts=territoryPaths(geometry);
  expect(parts.map(p=>p.length)).toEqual([2,1]);expect(JSON.stringify(geometry)).toBe(before);
  expect(parts[0][0][0]).toEqual({lng:0,lat:0});expect(parts[0][1].map(p=>[p.lng,p.lat])).toEqual([...hole].reverse());
  expect(layer('fictional-a').match(/<path/g)).toHaveLength(2);
});
test('selects only exact MASTER identity and ACTIVE associations',()=>{
  expect(layer('fictional-b')).toBe('');expect(layer('')).toBe('');
  expect(layer('fictional-a',[{...shape,lifecycleStatus:'RETIRED'}])).toBe('');
});
test('switching gang or removing selection leaves no obsolete polygons',()=>{
  expect(layer('fictional-a')).toContain('<path');expect(layer('fictional-b')).not.toContain('<path');
  expect(layer('fictional-a',[])).toBe('');
});
test('every documentary category has a distinct symbol and explicit legend',()=>{
  expect(new Set(Object.values(TERRITORY_SYMBOLS).map(s=>s.color)).size).toBe(5);
  for(const [categoryCode,symbol] of Object.entries(TERRITORY_SYMBOLS)) {
    expect(layer('fictional-a',[{...shape,categoryCode:categoryCode as SyntheticTerritoryShape['categoryCode']}])).toContain(symbol.color);
  }
  const html=renderToStaticMarkup(React.createElement(PandillasTerritoryLegend,{gangId:'fictional-a',activeCount:1,demonstration:true}));
  expect(html).toContain('DEMOSTRACIÓN SINTÉTICA');for(const s of Object.values(TERRITORY_SYMBOLS))expect(html).toContain(s.label);
});
test('never accepts unaccredited institutional geometries, even in tests',()=>{
  expect(layer('fictional-a',[{...shape,source:'UNACCREDITED'} as any])).toBe('');
  const original=process.env.NODE_ENV;
  try { Object.assign(process.env,{NODE_ENV:'production'});expect(layer('fictional-a')).toBe(''); }
  finally { Object.assign(process.env,{NODE_ENV:original}); }
});
test('rejects malformed coordinates without partial rendering',()=>{
  expect(()=>territoryPaths({type:'Polygon',coordinates:[[[NaN,0],[0,0],[1,1],[NaN,0]]]})).toThrow('TERRITORY_GEOMETRY_INVALID');
  expect(layer('fictional-a',[{...shape,geometry:{type:'MultiPolygon',coordinates:[[outer],[[[0,0]]]]}}])).toBe('');
});
test('production UI supplies no geometries, leaves legacy map layers and blocks writes',()=>{
  const ui=readFileSync('src/modules/pandillas/pandillas.ui.tsx','utf8');
  expect(ui).toContain('<PandillasTerritoryLayer key={selectedGangId} gangId={selectedMasterGang?.id || \'\'} />');
  expect(ui).toContain('showGisZones && filteredGisData.zones.map');expect(ui).toContain('showGisNodes && filteredGisData.nodes.map');
  expect(readFileSync('src/services/institutionalGangBoundary.ts','utf8')).toContain('NOMINAL_TERRITORY_WRITE_NOT_ACTIVATED');
  expect(layer('fictional-a',[])).toBe('');
});
test('Chrome synthetic visual evidence with mocked Google renderer and external network blocked',async()=>{
    const legend=renderToStaticMarkup(React.createElement(PandillasTerritoryLegend,{gangId:'fictional-a',activeCount:2,demonstration:true}));
    const shapes=[shape,{...shape,associationId:'synthetic-2',categoryCode:'REUNION' as const,geometry:{type:'Polygon' as const,coordinates:[outer.map(([x,y])=>[x-8,y-6] as [number,number])]}}];
    const html=`<html><body style="font:16px Arial;background:#f8fafc;padding:24px"><h1>Pandillas — prueba cartográfica aislada</h1>${legend}<svg width="900" height="350" viewBox="0 -10 300 190" style="background:#e2e8f0"><circle data-legacy="true" cx="270" cy="80" r="3" fill="#334155"/>${layer('fictional-a',shapes)}</svg><p>Renderizador Google simulado; sin mapa base ni datos DCAH reales. Hueco interior y componente separado preservados.</p></body></html>`;
    const output=join(tmpdir(),'pandillas-r5-1-synthetic-territory.png');
    const script=String.raw`const puppeteer=require('puppeteer-core'),assert=require('node:assert/strict');let html='';
      process.stdin.on('data',chunk=>html+=chunk);process.stdin.on('end',async()=>{let browser;try{
        browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-sandbox','--disable-gpu']});
        const page=await browser.newPage();await page.setViewport({width:1000,height:620});
        await page.setRequestInterception(true);page.on('request',request=>request.abort());await page.setContent(html);
        assert.equal(await page.$$eval('path',nodes=>nodes.length),3);
        assert.equal(await page.$eval('[data-rings="2"]',node=>node.getAttribute('fill-rule')),'nonzero');
        assert.ok(await page.$('[data-legacy]'));await page.screenshot({path:process.argv[1],fullPage:true});
      }catch(error){console.error(error);process.exitCode=1;}finally{if(browser)await browser.close();}});`;
    const result=spawnSync(process.execPath,['-e',script,output],{input:html,encoding:'utf8',timeout:50000});
    expect(result.error).toBeUndefined();expect(result.stderr).toBe('');expect(result.status).toBe(0);
    console.info('SYNTHETIC_VISUAL_EVIDENCE='+output);
},60000);

test('Chrome mounts real PandillasUI GIS, switches MASTER identity and removes synthetic overlays',()=>{
  // Reuse the established isolated component loader, not its server/write scenario.
  const harness=readFileSync('tests/testPandillasNominalTerritoryBrowserE2E.test.ts','utf8');
  const files=JSON.parse(harness.match(/const files=(\[[^\n]+\]);/)![1].replace(/'/g,'"')) as string[];
  files.push('src/modules/pandillas/components/PandillasTerritoryLayer.tsx','src/modules/pandillas/components/PandillasGisViewport.tsx');
  const modules=Object.fromEntries(files.map(path=>[path.replace(/\.tsx?$/,''),ts.transpileModule(readFileSync(path,'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText]));
  const start=harness.indexOf(' const script=String.raw`')+' const script=String.raw`'.length;
  let script=harness.slice(start,harness.indexOf(' const text=()=>page.evaluate',start));
  const rpcLine=script.split('\n').find(line=>line.includes('const rpc='))!;
  script=script.replace(rpcLine,`const rpc=async action=>{if(action!=='list')throw new Error('INSTITUTIONAL_OPERATION_FORBIDDEN');return [
    {id:'fictional-a',nombre:'Fictional Alpha',projectId:'synthetic-project',integrantes:[]},
    {id:'fictional-b',nombre:'Fictional Beta',projectId:'synthetic-project',integrantes:[]}];};`);
  script=script.replace("window.process={env:{}};","window.process={env:{NODE_ENV:'test'}};window.google={maps:{Point:function(){},Size:function(){},SymbolPath:{CIRCLE:0}}};");
  script=script.replace("'@react-google-maps/api':{useJsApiLoader:()=>({isLoaded:false})}",`'@react-google-maps/api':{
    useJsApiLoader:()=>({isLoaded:true}),
    GoogleMap:props=>React.createElement('svg',{'data-google-map-mock':'true',width:900,height:420,viewBox:'0 -10 300 210',style:{background:'#e2e8f0'}},props.children),
    Polygon:props=>{const rings=Array.isArray(props.paths[0])?props.paths:[props.paths];
      const d=rings.map(r=>r.map((p,i)=>(i?'L':'M')+((p.lng+10)*10)+','+((10-p.lat)*10)).join(' ')+' Z').join(' ');
      return React.createElement('path',{d,fillRule:'nonzero',fill:props.options.fillColor,fillOpacity:props.options.fillOpacity,
        stroke:props.options.strokeColor,'data-territory':props.options.zIndex===2?'true':'false','data-rings':rings.length});},
    Marker:()=>React.createElement('circle',{'data-legacy-marker':'true',cx:270,cy:80,r:4,fill:'#334155'}),
    Polyline:()=>React.createElement('line',{'data-legacy-line':'true',x1:250,y1:100,x2:280,y2:120,stroke:'#334155'}),InfoWindow:()=>null
  }`);
  script=script.replace("processGISData:()=>({nodes:[],zones:[],relationships:[]})",`processGISData:()=>({
    nodes:['Fictional Alpha','Fictional Beta'].map((gang,i)=>({member_id:'legacy-node-'+i,gang,location:{lat:0,lng:0},rol:'Integrante'})),
    zones:['Fictional Alpha','Fictional Beta'].map((gang,i)=>({zone_id:'legacy-zone-'+i,gang,points:[{lat:0,lng:16},{lat:2,lng:16},{lat:0,lng:18}],density:1,memberCount:1,influence_score:0})),relationships:[]})`);
  const fixtureShapes=[shape,{...shape,associationId:'synthetic-b',masterGangId:'fictional-b',categoryCode:'REUNION' as const,
    geometry:{type:'Polygon' as const,coordinates:[island]}}];
  script=script.replace("const main=load('src/modules/pandillas/pandillas.ui');",`
    const territorial=load('src/modules/pandillas/components/PandillasTerritoryLayer');
    const fixtures=${JSON.stringify(fixtureShapes)};
    mocks['./components/PandillasTerritoryLayer']={
      PandillasTerritoryLayer:props=>React.createElement(territorial.PandillasTerritoryLayer,{...props,syntheticShapes:fixtures}),
      PandillasTerritoryLegend:props=>React.createElement(territorial.PandillasTerritoryLegend,{...props,demonstration:true,
        activeCount:fixtures.filter(item=>item.masterGangId===props.gangId&&item.lifecycleStatus==='ACTIVE').length})};
    const main=load('src/modules/pandillas/pandillas.ui');`);
  script+=String.raw`
    await page.addStyleTag({content:'body{font:14px Arial;color:#172033;background:#f8fafc;margin:20px}button{margin:4px;padding:6px}#gis-tactical-map{height:540px!important;overflow:visible!important} svg[data-google-map-mock]{display:block;max-width:100%}aside{padding:12px;border:1px solid #94a3b8}'});
    const click=async text=>{await page.waitForFunction(t=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes(t)),{},text);await page.evaluate(t=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes(t)).click(),text);};
    const select=async id=>{await click('Panel Ejecutivo');await page.waitForSelector('[data-gang-id="'+id+'"]');await page.click('[data-gang-id="'+id+'"]');await click('Geointeligencia GIS');await page.waitForSelector('[data-google-map-mock]');};
    await select('fictional-a');
    await page.waitForFunction(()=>document.querySelectorAll('path[data-territory="true"]').length===2);
    assert.equal(await page.$eval('path[data-rings="2"]',n=>n.getAttribute('fill-rule')),'nonzero');
    assert.equal(await page.$eval('path[data-territory="true"]',n=>n.getAttribute('fill')),'#2563eb');
    await page.evaluate(()=>Array.from(document.querySelectorAll('label')).find(l=>l.textContent.includes('Seleccionar Todas')).querySelector('input').click());
    await page.waitForSelector('[data-legacy-marker]');await page.waitForSelector('path[data-territory="false"]');
    assert.equal(await page.$$eval('[data-legacy-marker]',nodes=>nodes.length),2);
    assert.ok(await page.$('aside[aria-label="Asentamientos documentados"]'));
    const clip=await page.evaluate(()=>{
      const map=document.querySelector('section[aria-label="Mapa táctico GEOINT"]').getBoundingClientRect();
      const legend=document.querySelector('aside[aria-label="Asentamientos documentados"]').getBoundingClientRect();
      return {x:0,y:map.top+window.scrollY,width:document.documentElement.clientWidth,height:legend.bottom-map.top+12};
    });
    await page.screenshot({path:process.argv[1],clip,captureBeyondViewport:true});
    await select('fictional-b');await page.waitForFunction(()=>document.querySelectorAll('path[data-territory="true"]').length===1);
    assert.equal(await page.$eval('path[data-territory="true"]',n=>n.getAttribute('fill')),'#0f766e');
    assert.ok(await page.$('[data-legacy-marker]'));assert.ok(await page.$('path[data-territory="false"]'));
    assert.equal(await page.$$eval('[data-legacy-marker]',nodes=>nodes.length),1);
    await click('Reiniciar');await click('Geointeligencia GIS');
    await page.waitForFunction(()=>document.querySelectorAll('path[data-territory="true"]').length===0);
    assert.ok(await page.$('[data-google-map-mock]'));assert.deepEqual(pageErrors,[]);
    const section=document.querySelector;
    console.log('REAL_PANDILLAS_UI_GIS_SYNTHETIC_PASS');
   }catch(error){console.error(error);process.exitCode=1;}finally{if(browser)await browser.close();}});
  `;
  script=script.replace('    const section=document.querySelector;','');
  const output=join(tmpdir(),'pandillas-r5-2-real-ui-synthetic-map.png');
  const result=spawnSync(process.execPath,['-e',script,output],{input:JSON.stringify(modules),encoding:'utf8',timeout:70000});
  expect(result.error).toBeUndefined();expect(result.stderr).toBe('');expect(result.status).toBe(0);
  expect(result.stdout).toContain('REAL_PANDILLAS_UI_GIS_SYNTHETIC_PASS');console.info('REAL_UI_SYNTHETIC_EVIDENCE='+output);
},80000);
