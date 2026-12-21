const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../upstream');
const write = (p,s) => fs.writeFileSync(path.join(root,p),s);
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const marker = '# OrbitDock Stream Dock models';
write('profiles.toml',read('profiles.toml').split(marker)[0] + `${marker}
[[device]]
id = "dock293"
label = "Stream Dock 293S"
keys = 15
columns = 5
rows = 3
model = "20GBA9901"
profile_device_type = 293
device_type = 293

[[device]]
id = "dockn3"
label = "Stream Dock N3"
keys = 6
columns = 3
rows = 2
encoders = 3
model = "20GBA9901"
profile_device_type = 303
device_type = 303

[[device]]
id = "dockn1"
label = "Stream Dock N1"
keys = 15
columns = 3
rows = 5
encoders = 1
model = "20GBA9901"
profile_device_type = 301
device_type = 301
`);
write('profiles/dock293.toml',read('profiles/mk2.toml').replace('name = "StarDeck MK2"','name = "OrbitDock 293S"').replace('deck = "mk2"','deck = "dock293"'));
let n3=read('profiles/mini.toml').replace('name = "StarDeck Mini"','name = "OrbitDock N3"').replace('deck = "mini"','deck = "dockn3"');
n3=n3.split('[[page]]').map((part,i)=>i ? part.trimEnd()+`\ndial = [
  { at = 0, dial = "encoder-instruments" },
  { at = 1, dial = "encoder-ship" },
  { at = 2, dial = "encoder-navigation" },
]\n\n` : part).join('[[page]]');
write('profiles/dockn3.toml',n3);
let n1=read('profiles/mk2.toml').replace('name = "StarDeck MK2"','name = "OrbitDock N1"').replace('deck = "mk2"','deck = "dockn1"').replace(/at = "(\d+),(\d+)"/g,(_,x,y)=>`at = "${y},${x}"`);
n1=n1.split('[[page]]').map((part,i)=>i ? part.trimEnd()+`\ndial = [{ at = 0, dial = "encoder-instruments" }]\n\n` : part).join('[[page]]');
write('profiles/dockn1.toml',n1);
console.log('Prepared 293S, N3 and N1 source profiles.');
