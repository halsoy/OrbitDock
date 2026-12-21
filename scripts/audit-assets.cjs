const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=path.join(root,'upstream'),bundle=path.join(root,'dist/com.community.orbitdock.sdPlugin');
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const original=json(path.join(source,'com.cloudimperiumgames.stardeck.sdPlugin/manifest.json')),ported=json(path.join(bundle,'manifest.json'));
assert.deepEqual(ported.Actions.map(a=>a.UUID.split('.').pop()),original.Actions.map(a=>a.UUID.split('.').pop()),'Every upstream action type must be preserved');
function table(base,file,name){const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(base,'propertyinspector',file),'utf8'),context);return JSON.parse(JSON.stringify(context.window[name]));}
const sourceBundle=path.join(source,'com.cloudimperiumgames.stardeck.sdPlugin');
const actions=table(bundle,'actions.js','SC_ACTIONS'),fields=table(bundle,'fields.js','SC_FIELDS'),icons=table(bundle,'icons.js','SC_ICONS');
for(const [file,key]of [['actions.js','SC_ACTIONS'],['fields.js','SC_FIELDS'],['icons.js','SC_ICONS'],['presets.js','SC_PRESETS']])assert.deepEqual(table(bundle,file,key),table(sourceBundle,file,key),'Generated catalogue changed in '+file);
const assets=fs.readFileSync(path.join(source,'assets.toml'),'utf8').split(/\[\[asset\]\]/).slice(1).map(block=>({action:block.match(/^action\s*=\s*"([^"]+)"/m)?.[1],icon:block.match(/^icon\s*=\s*"([^"]+)"/m)?.[1]}));
assert.equal(assets.length,actions.length);
for(const item of assets){assert(item.action&&item.icon);assert(actions.some(a=>a.name===item.action),item.action);assert(fs.existsSync(path.join(bundle,item.icon+'.png')),item.icon);}
for(const icon of icons)assert(fs.existsSync(path.join(bundle,'imgs/icons',icon.id+'.svg')),icon.id);
function files(dir,prefix=''){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name),prefix+e.name+'/'):[prefix+e.name]);}
const artwork=files(path.join(sourceBundle,'imgs'));
for(const file of artwork){const before=fs.readFileSync(path.join(sourceBundle,'imgs',file)),after=fs.readFileSync(path.join(bundle,'imgs',file));assert(before.equals(after),'Artwork differs or is missing: '+file);}
const report={actionTypes:ported.Actions.length,gameActions:actions.length,telemetryFields:fields.length,selectableIcons:icons.length,bundledArtworkFiles:artwork.length,missingAssets:0};
console.log('Full upstream catalogue and artwork audit: PASS\n'+JSON.stringify(report,null,2));
fs.mkdirSync(path.join(root,'build'),{recursive:true});fs.writeFileSync(path.join(root,'build/asset-audit.json'),JSON.stringify(report,null,2)+'\n');
