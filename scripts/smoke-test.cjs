const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {WebSocketServer}=require('ws');
const Zip=require('adm-zip');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),bundle=path.join(root,'dist/com.community.orbitdock.sdPlugin');
const manifest=JSON.parse(fs.readFileSync(path.join(bundle,'manifest.json')));
const models=JSON.parse(fs.readFileSync(path.join(root,'dist/profiles/index.json')));
const catalogue={window:{}};vm.runInNewContext(fs.readFileSync(path.join(bundle,'propertyinspector/actions.js'),'utf8'),catalogue);
const imagePath=s=>path.join(bundle,s.endsWith('.png')?s:s+'.png');
assert.equal(manifest.Actions.length,22);
assert.equal(manifest.CodePath,'orbitdock.exe');
assert.equal(manifest.Profiles.length,3,'Register all three native profiles with the host');
for(const registration of manifest.Profiles){
  const native=new Zip(path.join(bundle,registration.Name));
  const first=JSON.parse(native.readAsText('manifest.json'));
  assert.equal(first.Pages.Pages.length,7);
  for(const id of first.Pages.Pages.slice(1))assert(native.getEntry('profiles/'+id+'/manifest.json'));
}
const installerName=manifest.UUID+'.sdPlugin';
const installer=new Zip(path.join(root,'dist/store',installerName));
const completeInstaller=new Zip(path.join(root,'dist/OrbitDock-StreamDock.zip'));
for(const name of ['Install.cmd','Install.ps1'])assert(completeInstaller.readFile(name).equals(fs.readFileSync(path.join(root,name))),'Complete ZIP must contain the current '+name);
assert(installer.getEntries().every(e=>e.entryName.startsWith(installerName+'/')),'Native installer folder must match its filename');
assert(installer.getEntry(installerName+'/manifest.json'));
for(const a of manifest.Actions){
  assert(fs.existsSync(imagePath(a.Icon)),a.Icon);
  assert(fs.existsSync(path.join(bundle,a.PropertyInspectorPath)),a.UUID);
  for(const s of a.States)assert(fs.existsSync(imagePath(s.Image)),s.Image);
  assert(!a.Controllers.includes('Encoder'));
}
for(const m of models)for(const page of m.pages){
  const p=JSON.parse(fs.readFileSync(path.join(root,'dist/profiles',m.name,page,'manifest.json')));
  assert.equal(p.DeviceUUID,m.device);assert.deepEqual(p.Pages.Pages,m.pages);
  const grid=Object.values(p.Actions).filter(a=>a.Controller==='Keypad');
  assert(grid.length<= (m.name.endsWith('N3')?6:15));
  assert.equal(Object.values(p.Actions).filter(a=>a.Controller==='Knob').length,m.knobs.length);
  for(const a of Object.values(p.Actions))assert(manifest.Actions.some(x=>x.UUID===a.UUID),a.UUID);
}
console.log('Package structure, action icons, inspector and 21 native profile pages: PASS');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function runModel(model,pageIndex=0,auditAllTypes=false){
  const registrationToken=require('node:crypto').randomBytes(16).toString('hex').toUpperCase();
  const server=new WebSocketServer({host:'127.0.0.1',port:0});
  await new Promise(r=>server.once('listening',r));
  const messages=[],contexts=[],preview=path.join(root,'build/previews');fs.mkdirSync(preview,{recursive:true});
  let socket,child,stderr='';
  const waitFor=async (fn,label,timeout=15000)=>{
    const until=Date.now()+timeout;while(Date.now()<until){const x=messages.find(fn);if(x)return x;if(child?.exitCode!=null)throw Error(`Plugin exited ${child.exitCode}: ${stderr}`);await delay(40);}
    throw Error(`${model.name}: timeout ${label}. Last messages: ${JSON.stringify(messages.slice(-8)).slice(0,1800)}`);
  };
  try{
    server.on('connection',ws=>{socket=ws;ws.on('message',data=>{
      const m=JSON.parse(data);messages.push(m);
      if(m.event==='getGlobalSettings')ws.send(JSON.stringify({event:'didReceiveGlobalSettings',payload:{settings:{demo_mode:'data',log_level:'debug',auto_profile_switch:false,auto_profile_switch_prompted:true,key_intro_enabled:false}}}));
    });});
    const device={id:'test-device',name:model.name.replace('OrbitDock','Stream Dock')+' E',type:0,size:{columns:0,rows:0}};
    child=spawn(path.join(bundle,'orbitdock.exe'),['-port',String(server.address().port),'-pluginUUID',registrationToken,'-registerEvent','registerPlugin','-info',JSON.stringify({application:{platform:'windows',version:'3.10.198.0201',language:'en'},devices:[device]})],{cwd:bundle,windowsHide:true,env:{...process.env,SC_STREAMDECK_LOG:'debug'}});
    child.on('error',e=>{stderr+=e.message});child.stderr.on('data',d=>{stderr+=d});
    await waitFor(m=>m.event==='registerPlugin'&&m.uuid===registrationToken,'registration');
    await waitFor(m=>m.event==='getGlobalSettings'&&m.context===registrationToken,'global settings use runtime registration token');
    const send=o=>socket.send(JSON.stringify(o));
    const profile=JSON.parse(fs.readFileSync(path.join(root,'dist/profiles',model.name,model.pages[pageIndex],'manifest.json')));
    for(const [pos,a] of Object.entries(profile.Actions)){
      const context='ctx-'+pos;contexts.push({context,a});const [column,row]=pos.split(',').map(Number);
      send({event:'willAppear',action:a.UUID,context,device:device.id,payload:{controller:a.Controller,coordinates:{column,row},settings:a.Settings}});
    }
    if(auditAllTypes)for(const declaration of manifest.Actions){
      const id=declaration.UUID.split('.').pop(),context='audit-'+id;
      const settings={sd_page:pageIndex,sd_profile:model.name};
      if(id==='trigger')settings.action_name='v_lights';
      if(id==='state-toggle')settings.field_id='gear';
      if(id==='gauge')settings.field_id='speed';
      if(id==='annunciator')settings.field_id='ann_hit';
      if(id==='page-nav')settings.nav_page=2;
      const a={UUID:declaration.UUID,Name:declaration.Name,Controller:declaration.Controllers.includes('Knob')?'Knob':'Keypad',Settings:settings};
      contexts.push({context,a});
      send({event:'willAppear',action:a.UUID,context,device:device.id,payload:{controller:a.Controller,coordinates:{column:0,row:0},settings}});
    }
    if(auditAllTypes)for(const entry of catalogue.window.SC_ACTIONS){
      const context='catalogue-'+entry.name;
      const a={UUID:manifest.UUID+'.trigger',Name:entry.name,Controller:'Keypad',Settings:{action_name:entry.name,icon_style:'glyph',sd_page:pageIndex,sd_profile:model.name}};
      contexts.push({context,a});send({event:'willAppear',action:a.UUID,context,device:device.id,payload:{controller:'Keypad',coordinates:{column:0,row:0},settings:a.Settings}});
    }
    for(const {context,a}of contexts){
      const image=await waitFor(m=>m.event==='setImage'&&m.context===context&&m.payload.image?.startsWith('data:image/png;base64,'),'render '+a.Name);
      const png=Buffer.from(image.payload.image.split(',')[1],'base64');assert.equal(png.readUInt32BE(0),0x89504e47);assert(png.length>100);
      fs.writeFileSync(path.join(preview,model.name.replaceAll(' ','-')+'-page'+pageIndex+'-'+context+'.png'),png);
      assert.equal(image.payload.target,0);
    }
    const nav=contexts.find(x=>x.a.UUID.endsWith('.page-nav')); assert(nav);
    send({event:'keyDown',action:nav.a.UUID,context:nav.context,device:device.id,payload:{settings:nav.a.Settings}});
    send({event:'keyUp',action:nav.a.UUID,context:nav.context,device:device.id,payload:{settings:nav.a.Settings}});
    const switched=await waitFor(m=>m.event==='switchToProfile','navigation');
    assert.equal(switched.payload.profile,model.name+'.streamDockProfile');assert.equal(switched.payload.page,nav.a.Settings.nav_page);
    for(const k of contexts.filter(x=>x.a.Controller==='Knob')){
      for(const [event,extra]of [['dialRotate',{ticks:1}],['dialRotate',{ticks:-1}],['dialDown',{}],['dialUp',{}]])send({event,action:k.a.UUID,context:k.context,device:device.id,payload:{controller:'Knob',settings:k.a.Settings,...extra}});
    }
    const inspector=contexts.find(x=>x.a.UUID.endsWith('.status'));assert(inspector);
    send({event:'propertyInspectorDidAppear',action:inspector.a.UUID,context:inspector.context,device:device.id});
    const pi=await waitFor(m=>m.event==='sendToPropertyInspector'&&m.context===inspector.context,'inspector response');
    assert(pi.action.startsWith(manifest.UUID));
    if(auditAllTypes)for(const k of contexts.filter(x=>x.context.startsWith('audit-'))){
      send({event:'propertyInspectorDidAppear',action:k.a.UUID,context:k.context,device:device.id});
      const response=await waitFor(m=>m.event==='sendToPropertyInspector'&&m.context===k.context,'inspector '+k.a.Name);
      assert.equal(response.action,k.a.UUID);
      send({event:'didReceiveSettings',action:k.a.UUID,context:k.context,device:device.id,payload:{controller:k.a.Controller,settings:k.a.Settings}});
    }
    // Switch to real/offline mode: a missing game must not kill rendering or the process.
    send({event:'didReceiveGlobalSettings',payload:{settings:{demo_mode:'off',log_level:'debug',auto_profile_switch:false}}});
    await delay(250);
    for(const {context,a}of contexts)send({event:'willDisappear',action:a.UUID,context,device:device.id,payload:{controller:a.Controller,settings:a.Settings}});
    const errors=messages.filter(m=>m.event==='logMessage'&&/unreadable|unknown encoder|unknown action type/i.test(m.payload.message));
    assert.equal(errors.length,0,JSON.stringify(errors));
    console.log(`${model.name} / ${profile.OrbitDockPageLabel}: PNGs (${contexts.length} controls), page switch, knob events, inspector and offline transition: PASS${auditAllTypes?' (all 22 action types)':''}`);
  }finally{
    socket?.close();await delay(100);if(child&&child.exitCode===null)child.kill();
    for(const ws of server.clients)ws.terminate(); await new Promise(r=>server.close(r));
  }
}
(async()=>{for(const m of models)for(let i=0;i<m.pages.length;i++)await runModel(m,i,m.name==='OrbitDock N3'&&i===0);console.log('All 21 pages and 22 action types passed simulated-host checks. Physical hardware and live game are not covered.');})().catch(e=>{console.error(e);process.exitCode=1});
