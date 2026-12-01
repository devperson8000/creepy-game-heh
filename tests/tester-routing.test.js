import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('the protected Monochrome 2 test and launch rehearsal routes remain available',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const rewrites=new Set((config.rewrites||[]).map(r=>r.source));
 for(const path of ['/testmonochrome2','/testmonochrome2/','/testlaunch','/testlaunch/'])assert.ok(rewrites.has(path),path);
});
test('retired public routes have no Vercel rewrites or external redirects',()=>{
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 const rules=[...(config.rewrites||[]),...(config.redirects||[])];
 for(const path of ['/monochrome2','/monochrome2/','/monochrome2/play','/monochrome2/play/','/secretroom','/secretroom/','/sunnychen','/sunnychen/','/testhalloween','/testhalloween/','/backrooms','/backrooms/'])assert.equal(rules.some(r=>r.source===path),false,path);
});
