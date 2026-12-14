'use strict';
// Enforce configured API exclusions on normalized paths (Next 14 Windows
// matching keeps native backslashes). Only generated .nft metadata is edited.
const fs=require('node:fs'),path=require('node:path');
const match=require('next/dist/compiled/picomatch');
function configuredApiExclusions(config){
 return (config.outputFileTracingExcludes??config.experimental?.outputFileTracingExcludes)?.['/api/**/*'];
}
function filterApiTrace(files,pageDir,root,patterns){
 if(!Array.isArray(files)||files.some(file=>typeof file!=='string')||!Array.isArray(patterns)||patterns.some(p=>typeof p!=='string'))throw Error('INVALID_TRACE_EXCLUSION_INPUT');
 const matcher=match(patterns,{dot:true});
 return files.filter(file=>{const relative=path.relative(root,path.resolve(pageDir,file)).replace(/\\/g,'/');return relative.startsWith('../')||path.isAbsolute(relative)||!matcher(relative);});
}
async function main(){
 const {pathToFileURL}=require('node:url'),root=process.cwd(),dist=path.join(root,'.next'),server=path.join(dist,'server');
 const config=(await import(pathToFileURL(path.join(root,'next.config.mjs')).href)).default;
 const patterns=configuredApiExclusions(config);
 if(!patterns?.length)throw Error('API_TRACE_EXCLUSION_CONFIGURATION_REQUIRED');
 const manifest=JSON.parse(fs.readFileSync(path.join(server,'app-paths-manifest.json'),'utf8')),updates=[];let routes=0,removed=0;
 for(const [route,entry]of Object.entries(manifest)){
  if(!route.startsWith('/api/'))continue;if(typeof entry!=='string')throw Error('INVALID_ROUTE_ENTRY');
  const trace=path.resolve(server,entry+'.nft.json'),local=path.relative(server,trace);
  if(local.startsWith('..')||path.isAbsolute(local))throw Error('TRACE_OUTSIDE_BUILD_DIRECTORY');
  const original=JSON.parse(fs.readFileSync(trace,'utf8')),files=filterApiTrace(original.files,path.dirname(trace),root,patterns);routes++;
  if(files.length!==original.files.length){removed+=original.files.length-files.length;updates.push([trace,{...original,files}]);}
 }
 if(!routes)throw Error('API_ROUTE_TRACES_REQUIRED');
 for(const [trace,content]of updates)fs.writeFileSync(trace,JSON.stringify(content));
 require('./verify-inegi-road-build.cjs').verify(root);
 require('./verify-pandillas-cartography-build.cjs').verify(root);
 process.stdout.write(JSON.stringify({status:'CONFIGURED_API_TRACE_EXCLUSIONS_APPLIED',routes,updatedTraces:updates.length,excludedReferences:removed,sourceFilesDeleted:0})+'\n');
}
module.exports={filterApiTrace,configuredApiExclusions};
if(require.main===module)main().catch(()=>{process.stderr.write('API_TRACE_EXCLUSION_FAILED\n');process.exitCode=1;});
