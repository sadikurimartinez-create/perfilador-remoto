'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const relativeAsset='src/data/dcah/dcah-2025-01.reference.geojson.gz';
const expectedSha256='c51b2d60d9be667c839562a5c78fb1a370cf325aef21680209522f0e23cf2d57';
function verify(root){
 const asset=path.join(root,relativeAsset);
 if(!fs.existsSync(asset))throw Error('PANDILLAS_CARTOGRAPHY_PACKAGE_MISSING');
 if(crypto.createHash('sha256').update(fs.readFileSync(asset)).digest('hex')!==expectedSha256)throw Error('PANDILLAS_CARTOGRAPHY_PACKAGE_INTEGRITY');
 const server=path.join(root,'.next/server'),routes=JSON.parse(fs.readFileSync(path.join(server,'app-paths-manifest.json'),'utf8'));
 for(const route of ['/pandillas/page','/project/[id]/page']){
  if(typeof routes[route]!=='string')throw Error('PANDILLAS_CARTOGRAPHY_ROUTE_MISSING');
  const trace=path.join(server,routes[route]+'.nft.json'),metadata=JSON.parse(fs.readFileSync(trace,'utf8'));
  if(!metadata.files.some(file=>path.resolve(path.dirname(trace),file)===asset))throw Error('PANDILLAS_CARTOGRAPHY_NOT_TRACED');
 }
 console.log(JSON.stringify({status:'PANDILLAS_CARTOGRAPHY_TRACED',routes:2,sha256:expectedSha256}));
}
module.exports={verify,relativeAsset,expectedSha256};
if(require.main===module)verify(process.cwd());
