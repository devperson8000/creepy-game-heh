import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('retired pages have no public Vercel redirect or rewrite',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const retired=[
  '/monochrome2','/monochrome2/','/monochrome2/play','/monochrome2/play/',
  '/testhalloween','/testhalloween/','/sunnychen','/sunnychen/',
  '/secretroom','/secretroom/'
 ];
 for(const path of retired){
  assert.equal((config.redirects??[]).some(route=>route.source===path),false,path+' redirect');
  assert.equal((config.rewrites??[]).some(route=>route.source===path),false,path+' rewrite');
 }
 const active=(config.rewrites??[]).map(route=>route.source);
 for(const path of ['/backrooms','/backrooms/','/monochrome1','/monochrome1/','/testmonochrome2','/testmonochrome2/'])assert.ok(active.includes(path),path+' remains available');
 const entry=readFileSync('src/entry.js','utf8');
 assert.doesNotMatch(entry,/startSunnyChen|isSunnyChenPath|isSecretRoomPath/);
 assert.match(entry,/\/secretroom/,'the retired URL is guarded in local SPA fallback');
 const game=readFileSync('src/game.js','utf8');
 assert.match(game,/from '\.\/secretroom\.js'/,'the hidden in-map Secret Room remains embedded');
});
