const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(root,'build/watcher-test-'));
const fixture=path.join(dir,'fixture.json'),stateDir=path.join(dir,'state');
const a='a'.repeat(40),b='b'.repeat(40);
const snapshot={branch:'main',head:{sha:a},releases:[],tags:[]};
const save=()=>fs.writeFileSync(fixture,JSON.stringify(snapshot));save();
function run(extra=[],ok=true){const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'Watch-Upstream.ps1'),'-FixturePath',fixture,'-StateDirectory',stateDir,'-NoNotify',...extra],{encoding:'utf8',windowsHide:true});assert.equal(result.status,ok?0:1,result.stdout+result.stderr);return result.stdout;}
const state=()=>JSON.parse(fs.readFileSync(path.join(stateDir,'upstream-state.json'),'utf8'));
run(['-Initialize']);assert.equal(state().lastSeenCommit,a);
assert(run().includes('No new upstream changes'));assert(!fs.existsSync(path.join(stateDir,'LATEST-UPDATE.md')));
snapshot.head.sha=b;snapshot.releases=[{id:1,name:'Test release',html_url:'https://example.invalid/release'}];snapshot.tags=[{name:'v-test'}];
snapshot.compare={commits:[{commit:{message:'Test telemetry change\nDetails'},html_url:'https://example.invalid/commit'}],files:[{filename:'crates/sc-telemetry-proto/proto/api.proto'},{filename:'profiles/mini.toml'}]};save();
assert(run().includes('Update detected'));assert.equal(state().lastSeenCommit,b);
const report=fs.readFileSync(path.join(stateDir,'LATEST-UPDATE.md'),'utf8');assert(report.includes('Test telemetry change'));assert(report.includes('New release'));assert(report.includes('New tag'));assert(report.includes('telemetry schemas'));assert(report.includes('native profile conversion'));
const reports=()=>fs.readdirSync(stateDir).filter(f=>f.startsWith('update-')).length;
assert.equal(reports(),1);run();assert.equal(reports(),1);
snapshot.head.sha='bad';save();run([],false);assert.equal(state().lastSeenCommit,b);assert(state().lastError);
snapshot.head.sha=b;save();assert(run().includes('Recovered'));assert.equal(state().lastError,null);assert.equal(reports(),1);
console.log('Watcher: baseline, unchanged quiet checks, commit/release/tag report, duplicate suppression, error preservation and recovery: PASS');
