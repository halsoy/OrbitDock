const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),reference=path.resolve(process.argv[2]||path.join(root,'build/original-reference')),vendored=path.join(root,'upstream');
const commit=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:reference,encoding:'utf8'}).trim();
const baseline=JSON.parse(fs.readFileSync(path.join(root,'upstream.json'),'utf8')).baselineCommit;
assert.equal(commit,baseline,'Upstream has advanced; review new upstream changes before relying on this comparison');
const files=cp.execFileSync('git',['ls-files','-z'],{cwd:reference}).toString().split('\0').filter(Boolean);
const allowed=new Set(['crates/sc-streamdeck/tests/plugin.rs','com.cloudimperiumgames.stardeck.sdPlugin/propertyinspector/pi.js','Cargo.lock','com.cloudimperiumgames.stardeck.sdPlugin/imgs/category.png','com.cloudimperiumgames.stardeck.sdPlugin/imgs/category@2x.png','com.cloudimperiumgames.stardeck.sdPlugin/imgs/plugin.png','com.cloudimperiumgames.stardeck.sdPlugin/imgs/plugin@2x.png','crates/sc-streamdeck/src/deck.rs','crates/sc-streamdeck/src/main.rs','crates/sc-streamdeck/src/keys/game/key.rs','crates/sc-telemetry-proto/Cargo.toml','crates/sc-telemetry-proto/build.rs','crates/sd-protocol/src/conn.rs','crates/sd-protocol/src/lib.rs','profiles.toml','xtask/src/brand_art.rs','xtask/src/action_icons.rs']);
allowed.add('crates/sc-streamdeck/src/profiles.rs');
allowed.add('crates/sc-streamdeck/src/switching.rs');
const changed=[],missing=[],unexpected=[];
for(const file of files){const dst=path.join(vendored,file);if(!fs.existsSync(dst)){missing.push(file);continue;}
 let a=fs.readFileSync(path.join(reference,file)),b=fs.readFileSync(dst);
 if(!/\.(png|ttf|otf|jpg|gif|ico|webp)$/.test(file)){a=Buffer.from(a.toString('utf8').replaceAll('\r\n','\n'));b=Buffer.from(b.toString('utf8').replaceAll('\r\n','\n'));}
 if(!a.equals(b)){changed.push(file);if(!allowed.has(file))unexpected.push(file);}
}
assert.deepEqual(missing,[],'Original source files are missing');assert.deepEqual(unexpected,[],'Unexpected upstream changes');
const report={upstreamCommit:commit,originalTrackedFiles:files.length,missingOriginalFiles:missing.length,identicalOriginalFiles:files.length-changed.length,intentionallyChangedFiles:changed};
fs.mkdirSync(path.join(root,'build'),{recursive:true});fs.writeFileSync(path.join(root,'build/upstream-comparison.json'),JSON.stringify(report,null,2)+'\n');
console.log('Fresh upstream source comparison: PASS\n'+JSON.stringify(report,null,2));
