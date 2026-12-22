const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const Zip=require('adm-zip');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'upstream/com.cloudimperiumgames.stardeck.sdPlugin');
const dist=path.join(root,'dist'), bundle=path.join(dist,'com.community.orbitdock.sdPlugin');
const OLD='com.cloudimperiumgames.stardeck', UUID='com.community.orbitdock';
const write=(p,v)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,typeof v==='string'||Buffer.isBuffer(v)?v:JSON.stringify(v,null,2)+'\n');};
const replace=s=>s.replaceAll(OLD,UUID).replaceAll('StarDeck','OrbitDock');
const manifest=JSON.parse(replace(fs.readFileSync(path.join(source,'manifest.json'),'utf8')));
manifest.Name=manifest.Category='OrbitDock'; manifest.Author='Community port; original engine by Cloud Imperium Games';
manifest.Version='0.1.0.3'; manifest.Software.MinimumVersion='3.10';
manifest.Description='Unofficial, independent Star Citizen telemetry and controls for MiraBox Stream Dock. Neither endorsed nor supported by RSI or CIG.';
manifest.CodePath=manifest.CodePathWin='orbitdock.exe';
delete manifest.Profiles; // Stream Dock profiles are installed separately in its native flat format.
for(const a of manifest.Actions){
  a.PropertyInspectorPath=manifest.PropertyInspectorPath;
  a.UserTitleEnabled=a.States.some(s=>s.ShowTitle);
  a.Controllers=a.Controllers.includes('Encoder')?['Knob','Information']:['Keypad','Information'];
  delete a.Encoder; delete a.Description; delete a.SettingsSchema;
}
for(const dir of ['imgs','propertyinspector','layouts']){
  fs.cpSync(path.join(source,dir),path.join(bundle,dir),{recursive:true});
}
function rewriteText(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,e.name); if(e.isDirectory())rewriteText(p);
  else if(/\.(js|html|json|css)$/.test(e.name))write(p,replace(fs.readFileSync(p,'utf8')));
}}
rewriteText(path.join(bundle,'propertyinspector'));
fs.copyFileSync(path.join(root,'ui/streamdock-pages.js'),path.join(bundle,'propertyinspector/streamdock-pages.js'));
const inspectorFile=path.join(bundle,'propertyinspector/pi.html');
write(inspectorFile,fs.readFileSync(inspectorFile,'utf8').replace('</body>','<script src="streamdock-pages.js"></script>\n</body>'));
write(path.join(bundle,'manifest.json'),manifest);
const binary=path.join(root,'upstream/target/release/sc-streamdeck.exe');
if(!fs.existsSync(binary))throw Error('Build the release binary first (Build.ps1).');
fs.copyFileSync(binary,path.join(bundle,'orbitdock.exe'));
for(const name of ['LICENSE','NOTICE','THIRD_PARTY_LICENSES.md','THIRD_PARTY_NOTICES.txt','TRADEMARKS.md'])fs.copyFileSync(path.join(root,'upstream',name),path.join(bundle,name));
fs.cpSync(path.join(root,'upstream/LICENSES'),path.join(bundle,'LICENSES'),{recursive:true});
fs.copyFileSync(path.join(root,'upstream/tools/sc-icons/LICENSE.md'),path.join(bundle,'CIG-ASSET-LICENSE.md'));
fs.copyFileSync(path.join(root,'README.md'),path.join(bundle,'README.md'));
for(const name of ['COMPATIBILITY.md','UPSTREAM.md'])fs.copyFileSync(path.join(root,name),path.join(bundle,name));

const digits='0123456789ABCDEFGHIJKLMNOPQRSTVW';
function pageDir(uuid){let v=BigInt('0x'+uuid.replaceAll('-',''));let out=digits[Number(v&7n)<<2];v>>=3n;for(let i=0;i<25;i++){out=digits[Number(v&31n)]+out;v>>=5n;}return out+'Z';}
function stableId(s){const h=crypto.createHash('sha256').update(s).digest('hex').slice(0,32).toUpperCase();return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}
const models=[
  {name:'OrbitDock 293S',device:'StreamDock[293S]',knobs:[]},
  {name:'OrbitDock N3',device:'MBox-N3E ',knobs:['3,0','3,1','4,1']},
  {name:'OrbitDock N1',device:'MBox-N1E',knobs:['1,5']},
];
const index=[];
manifest.Profiles=[];
for(const model of models){
  const z=new Zip(path.join(source,'profiles',model.name+'.streamDeckProfile'));
  const entry=z.getEntries().find(e=>/^[^/]+\/manifest.json$/.test(e.entryName));
  const base=JSON.parse(z.readAsText(entry)); const prefix=entry.entryName.slice(0,-'manifest.json'.length);
  const ids=base.Pages.Pages.map(id=>stableId(model.name+id)+'.sdProfile');
  const profileRoot=path.join(dist,'profiles',model.name);
  base.Pages.Pages.forEach((id,i)=>{
    const p=prefix+'Profiles/'+pageDir(id)+'/';
    const page=JSON.parse(replace(z.readAsText(p+'manifest.json')));
    const actions={};
    for(const controller of page.Controllers)for(const [at,original]of Object.entries(controller.Actions||{})){
      const a=structuredClone(original); delete a.Plugin;
      a.Controller=controller.Type==='Encoder'?'Knob':'Keypad';
      if(controller.Type==='Encoder'){
        const slot=model.knobs[Number(at.split(',')[0])]; if(!slot)throw Error('Missing knob slot'); actions[slot]=a;
      }else actions[at]=a;
    }
    const out={Actions:actions,DeviceModel:'20GBA9901',DeviceSerialNumber:'',DeviceUUID:model.device,Name:model.name,Pages:{Current:ids[0],Pages:ids},Version:'1.0',OrbitDockPageLabel:page.Name};
    const dst=path.join(profileRoot,ids[i]); write(path.join(dst,'manifest.json'),out);
    for(const e of z.getEntries())if(e.entryName.startsWith(p)&&!e.isDirectory&&!e.entryName.endsWith('manifest.json'))write(path.join(dst,e.entryName.slice(p.length)),e.getData());
  });
  index.push({...model,pages:ids});
  // Native Stream Dock export format: first page at root, remaining pages under profiles/.
  const nativeProfile=new Zip();
  nativeProfile.addLocalFolder(path.join(profileRoot,ids[0]));
  for(const id of ids.slice(1))nativeProfile.addLocalFolder(path.join(profileRoot,id),'profiles/'+id);
  const nativeName=model.name+'.streamDockProfile';
  nativeProfile.writeZip(path.join(bundle,nativeName));
  manifest.Profiles.push({Name:nativeName,DeviceType:model.name.endsWith('N3')?303:model.name.endsWith('N1')?301:293,ReadOnly:false,DontAutoSwitchWhenInstalled:true});
}
write(path.join(bundle,'manifest.json'),manifest);
write(path.join(dist,'profiles/index.json'),index);
for(const name of ['Install.ps1','Install.cmd'])fs.copyFileSync(path.join(root,name),path.join(dist,name));
fs.copyFileSync(path.join(root,'README.md'),path.join(dist,'README.md'));
for(const name of ['COMPATIBILITY.md','UPSTREAM.md','LICENSE','CIG-ASSET-LICENSE.md'])fs.copyFileSync(path.join(root,name),path.join(dist,name));
const archive=new Zip(); archive.addLocalFolder(bundle,path.basename(bundle));
fs.mkdirSync(path.join(dist,'store'),{recursive:true});
archive.writeZip(path.join(dist,'store',UUID+'.sdPlugin'));
const complete=new Zip();complete.addLocalFolder(bundle,path.basename(bundle));complete.addLocalFolder(path.join(dist,'profiles'),'profiles');
for(const name of ['Install.ps1','Install.cmd','README.md','COMPATIBILITY.md','UPSTREAM.md','LICENSE','CIG-ASSET-LICENSE.md'])complete.addLocalFile(path.join(dist,name));
complete.writeZip(path.join(dist,'OrbitDock-StreamDock.zip'));
console.log(`Packaged ${manifest.Actions.length} action types, ${models.length} device layouts, ${index.reduce((n,m)=>n+m.pages.length,0)} pages.`);
