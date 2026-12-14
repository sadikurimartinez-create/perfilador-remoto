const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {verify,relativeAsset}=require('../scripts/verify-pandillas-cartography-build.cjs');
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'pandillas-cartography-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
function prepare(root,trace=true){
 const source=path.join(__dirname,'..',relativeAsset),asset=path.join(root,relativeAsset);fs.mkdirSync(path.dirname(asset),{recursive:true});fs.copyFileSync(source,asset);
 const server=path.join(root,'.next/server'),routes={'/pandillas/page':'app/pandillas/page.js','/project/[id]/page':'app/project/[id]/page.js'};fs.mkdirSync(server,{recursive:true});fs.writeFileSync(path.join(server,'app-paths-manifest.json'),JSON.stringify(routes));
 for(const entry of Object.values(routes)){const f=path.join(server,entry+'.nft.json');fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify({files:trace?[path.relative(path.dirname(f),asset)]:[]}));}
}
test('a clean export missing the runtime cartography cannot pass postbuild',t=>{assert.throws(()=>verify(fixture(t)),/PACKAGE_MISSING/);});
test('unapproved cartography bytes cannot pass postbuild',t=>{const root=fixture(t),f=path.join(root,relativeAsset);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,'invalid');assert.throws(()=>verify(root),/PACKAGE_INTEGRITY/);});
test('the asset present in source but omitted from the function still fails',t=>{const root=fixture(t);prepare(root,false);assert.throws(()=>verify(root),/NOT_TRACED/);});
test('both Pandillas entry points include the exact approved runtime asset',t=>{const root=fixture(t);prepare(root);assert.doesNotThrow(()=>verify(root));});
