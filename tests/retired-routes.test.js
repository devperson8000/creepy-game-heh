import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const retired=['/monochrome2','/monochrome2/','/monochrome2/play','/monochrome2/play/','/testhalloween','/testhalloween/','/sunnychen','/sunnychen/','/secretroom','/secretroom/','/backrooms','/backrooms/'];
test('the app entry explicitly blocks retired public URLs',()=>{
 const entry=readFileSync('src/entry.js','utf8');
 for(const path of ['/monochrome2','/monochrome2/play','/secretroom','/sunnychen','/testhalloween','/backrooms'])assert.ok(entry.includes(path),path);
 assert.match(entry,/retiredPaths\.has\(pathname\)/);
});
test('Vercel has no rewrite or redirect for retired public paths',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const rules=[...(config.rewrites||[]),...(config.redirects||[])];
 for(const path of retired)assert.equal(rules.some(r=>r.source===path),false,path);
});
test('standalone Secret Room and Sunny Chen routes are removed while the in-game Secret Room remains',()=>{
 for(const path of ['src/secretroom-route.js','src/sunnychen-route.js','src/sunnychen.js','src/sunnychen.css','tests/secretroom-routing.test.js','tests/sunnychen-routing.test.js'])assert.equal(existsSync(path),false,path);
 assert.equal(existsSync('src/secretroom.js'),true,'in-game Secret Room engine remains');
 const game=readFileSync('src/game.js','utf8');assert.match(game,/import \{startSecretRoom\} from '\.\/secretroom\.js'/);
});
