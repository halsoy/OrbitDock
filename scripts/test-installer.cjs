const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),Zip=require('adm-zip');
const suite=fs.mkdtempSync(path.join(root,'build/installer-test-'));
const quote=s=>"'"+s.replaceAll("'","''")+"'";
function fixture(name){
 const base=path.join(suite,name),source=path.join(base,'extracted release'),appdata=path.join(base,'Roaming');
 fs.mkdirSync(source,{recursive:true});fs.mkdirSync(appdata,{recursive:true});
 for(const n of ['Install.ps1','Install.cmd'])fs.copyFileSync(path.join(root,n),path.join(source,n));
 const plugin=path.join(source,'com.community.orbitdock.sdPlugin');fs.mkdirSync(plugin);
 fs.writeFileSync(path.join(plugin,'orbitdock.exe'),'fixture executable');fs.writeFileSync(path.join(plugin,'manifest.json'),'{}');
 fs.writeFileSync(path.join(plugin,'OrbitDock N1.streamDockProfile'),Buffer.alloc(0));
 const pages=['test-page.sdProfile'];const model={name:'OrbitDock N1',pages};
 const profile=path.join(source,'profiles',model.name,pages[0]);fs.mkdirSync(profile,{recursive:true});
 fs.writeFileSync(path.join(profile,'manifest.json'),JSON.stringify({Name:model.name,DeviceUUID:'MBox-N1E',Pages:{Current:pages[0],Pages:pages}}));
 fs.writeFileSync(path.join(source,'profiles/index.json'),JSON.stringify([model]));
 return {base,source,appdata,pages};
}
function host(f,relative='HotSpot/StreamDock'){
 const p=path.join(f.appdata,relative);for(const n of ['config','plugins','profiles'])fs.mkdirSync(path.join(p,n),{recursive:true});return p;
}
function run(f,args='',processMock='@()'){
 const result=cp.spawnSync('powershell.exe',['-NoLogo','-NoProfile','-ExecutionPolicy','Bypass','-Command',`function Get-Process { ${processMock} }; & ${quote(path.join(f.source,'Install.ps1'))} ${args}`],{env:{...process.env,APPDATA:f.appdata},encoding:'utf8',windowsHide:true,timeout:30000});
 assert(!result.error,String(result.error));return {...result,text:result.stdout+result.stderr};
}
function installed(p){return fs.existsSync(path.join(p,'plugins/com.community.orbitdock.sdPlugin/orbitdock.exe'));}
let f=fixture('single existing standard root'),p=host(f),r=run(f);
assert.equal(r.status,0,r.text);assert(installed(p));assert(fs.existsSync(path.join(p,'profiles',f.pages[0],'manifest.json')));
assert.match(r.text,/installed successfully/);
const kept=path.join(p,'profiles',f.pages[0],'manifest.json'),custom=JSON.parse(fs.readFileSync(kept));custom.CustomUserLayout=true;fs.writeFileSync(kept,JSON.stringify(custom));
r=run(f);assert.equal(r.status,0,r.text);assert(JSON.parse(fs.readFileSync(kept)).CustomUserLayout,'upgrade must preserve layouts');
const native=new Zip(path.join(p,'plugins/com.community.orbitdock.sdPlugin/OrbitDock N1.streamDockProfile'));
assert(JSON.parse(native.readAsText('manifest.json')).CustomUserLayout,'registered native export must preserve the installed layout');
const extraId='user-added-page.sdProfile',nested=path.join(p,'profiles',f.pages[0],'profiles',extraId);fs.mkdirSync(nested,{recursive:true});fs.writeFileSync(path.join(nested,'manifest.json'),JSON.stringify({Name:'Custom foot page',Actions:{user:'configured'}}));
const nestedRoot=JSON.parse(fs.readFileSync(kept));nestedRoot.Pages.Pages.push(extraId);fs.writeFileSync(kept,JSON.stringify(nestedRoot));
r=run(f);assert.equal(r.status,0,r.text);const nestedExport=new Zip(path.join(p,'plugins/com.community.orbitdock.sdPlugin/OrbitDock N1.streamDockProfile'));assert(nestedExport.getEntries().every(e=>!e.entryName.includes('\\')));assert.equal(JSON.parse(nestedExport.readAsText('profiles/'+extraId+'/manifest.json')).Actions.user,'configured');
r=run(f,'-ReplaceProfiles');assert.equal(r.status,0,r.text);assert(!JSON.parse(fs.readFileSync(kept)).CustomUserLayout);
f=fixture('different vendor and spaces ø');p=host(f,'AJAZZ/Stream Dock');r=run(f);assert.equal(r.status,0,r.text);assert(installed(p));
assert(!fs.existsSync(path.join(f.appdata,'HotSpot')),'must not create assumed destination');
f=fixture('293SV3 detection');p=host(f);let family=path.join(p,'profiles/existing293.sdProfile');fs.mkdirSync(family);fs.writeFileSync(path.join(family,'manifest.json'),JSON.stringify({Name:'User 293 layout',DeviceUUID:'StreamDock[293SV3]'}));r=run(f);assert.equal(r.status,0,r.text);assert(r.text.includes('293 profile device family: StreamDock[293SV3]'));
family=path.join(p,'profiles/another293.sdProfile');fs.mkdirSync(family);fs.writeFileSync(path.join(family,'manifest.json'),JSON.stringify({Name:'Another 293 layout',DeviceUUID:'StreamDock[293S]'}));r=run(f);assert.notEqual(r.status,0);assert.match(r.text,/Several 293 device families/);
family=path.join(p,'profiles/preserved293.sdProfile');fs.mkdirSync(family);fs.writeFileSync(path.join(family,'manifest.json'),JSON.stringify({Name:'OrbitDock 293S',DeviceUUID:'StreamDock[293SV3]'}));r=run(f);assert.equal(r.status,0,r.text);assert(r.text.includes('293 profile device family: StreamDock[293SV3]'),'preserved scenes keep their binding despite unused installed families');
f=fixture('missing host');r=run(f);assert.notEqual(r.status,0);assert.match(r.text,/No existing Stream Dock data folder/);assert.deepEqual(fs.readdirSync(f.appdata),[]);
f=fixture('ambiguous host');const a=host(f),b=host(f,'AJAZZ/Stream Dock');r=run(f);assert.notEqual(r.status,0);assert.match(r.text,/Multiple Stream Dock/);assert(!installed(a)&&!installed(b));
r=run(f,`-StreamDockRoot ${quote(b)}`);assert.equal(r.status,0,r.text);assert(!installed(a)&&installed(b));
f=fixture('custom explicit path');p=path.join(f.base,'custom data');for(const n of ['config','plugins'])fs.mkdirSync(path.join(p,n),{recursive:true});r=run(f,`-StreamDockRoot ${quote(p)}`);assert.equal(r.status,0,r.text);assert(installed(p));
f=fixture('closed window source error');p=host(f);fs.unlinkSync(path.join(f.source,'com.community.orbitdock.sdPlugin/orbitdock.exe'));r=run(f);assert.notEqual(r.status,0);assert.match(r.text,/source-code ZIP/);assert(!installed(p));
f=fixture('preflight missing page');p=host(f);fs.unlinkSync(path.join(f.source,'profiles/OrbitDock N1',f.pages[0],'manifest.json'));r=run(f);assert.notEqual(r.status,0);assert(!installed(p));
f=fixture('collision');p=host(f);const collision=path.join(p,'profiles',f.pages[0]);fs.mkdirSync(collision,{recursive:true});fs.writeFileSync(path.join(collision,'manifest.json'),'{"Name":"My existing profile"}');r=run(f);assert.notEqual(r.status,0);assert.match(r.text,/Profile ID collision/);assert(!installed(p));
f=fixture('running host');p=host(f);r=run(f,'',"[pscustomobject]@{ ProcessName='StreamDock' }");assert.notEqual(r.status,0);assert.match(r.text,/system-tray/);assert(!installed(p));
f=fixture('read only diagnose');p=host(f);r=run(f,'-Diagnose');assert.equal(r.status,0,r.text);assert.match(r.text,/No files were changed/);assert(!installed(p));
// Exercise the actual batch launcher under Windows PowerShell 5.1, including its saved failure log.
for(const fail of [false,true]){
 f=fixture(fail?'launcher failure':'launcher success');if(!fail)host(f);
 const result=cp.spawnSync('cmd.exe',['/d','/c',`call "${path.join(f.source,'Install.cmd')}" -Diagnose`],{env:{...process.env,APPDATA:f.appdata},input:'\r\n',encoding:'utf8',windowsHide:true,windowsVerbatimArguments:true,timeout:30000});
 assert(!result.error,String(result.error));assert.equal(result.status,fail?1:0,result.stdout+result.stderr);
 const log=fs.readFileSync(path.join(f.source,'OrbitDock-install.log'),'utf8');assert.match(log,fail?/No existing Stream Dock data folder/:/Diagnosis complete/);
}
console.log('Installer: destination detection, ambiguity, custom paths, preflight, collisions, running host, read-only diagnosis and persistent launcher logs: PASS');
console.log('Test fixtures: '+suite);
