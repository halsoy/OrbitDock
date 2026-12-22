// Exercise the actual packaged inspector using the upstream headless DOM/host harness.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),harness=path.join(root,'upstream/crates/sc-streamdeck/tests/pi/globals.js');
let source=fs.readFileSync(harness,'utf8');
source=source.replace("context.connectElgatoStreamDeckSocket(","vm.runInContext(fs.readFileSync(path.join(dir, 'streamdock-pages.js'), 'utf8'), context);\n  context.connectElgatoStreamDeckSocket(");
source=source.replace('let failures = 0;',`
const manualTests = {
 'bundled defaults show both names and page numbers'() {
   const pi=open({});
   assert.ok(pi.labels('global-flight-page').includes('Flight — default page 1'));
   assert.ok(pi.labels('global-on-foot-page').includes('On Foot — default page 3'));
   assert.ok(pi.get('orbitdock-page-help').textContent.includes('Create that page'));
 },
 'page five saves and survives reopening and unrelated edits'() {
   const pi=open({}); pi.change('global-on-foot-page','page:5');
   assert.strictEqual(pi.saved().profile_on_foot_page,'page:5');
   const again=open(pi.saved()); assert.strictEqual(again.get('global-on-foot-page').value,'page:5');
   assert.strictEqual(again.values('global-on-foot-page').filter(x=>x==='page:5').length,1);
   again.change('global-auto-profile','false'); assert.strictEqual(again.saved().profile_on_foot_page,'page:5');
 },
 'same, disabled, explicit and bundled assignments coexist'() {
   const pi=open({profile_on_foot_page:'page:5',profile_eva_page:'same',profile_mining_page:'none'});
   assert.strictEqual(pi.get('global-eva-page').value,'same');
   assert.strictEqual(pi.get('global-mining-page').value,'none');
   pi.change('global-flight-page','page:1'); assert.strictEqual(pi.saved().profile_flight_page,'page:1');
   pi.change('global-on-foot-page','On Foot'); assert.strictEqual(pi.saved().profile_on_foot_page,'On Foot');
 }
};
let failures = 0;`);
source=source.replace('Object.entries(tests)', 'Object.entries(manualTests)').replaceAll('Object.keys(tests).length','Object.keys(manualTests).length');
vm.runInNewContext(source,{require:createRequire(harness),console,process:{argv:['node',harness,path.join(root,'dist/com.community.orbitdock.sdPlugin/propertyinspector')],exit:code=>{if(code)process.exitCode=code;}}},{filename:harness});
