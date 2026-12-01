#!/usr/bin/env node
// Checks a deployed site for Monochrome 2 launch readiness (release clock, routes, assets, the edit, the launch logic).
//   node scripts/check-launch-live.mjs https://creepy-game-heh.vercel.app
// Exits 1 if anything fails. The same checks run in the browser on the password-protected /testlaunch page.
import {runLaunchChecks,formatReport} from '../src/monochrome2-launch-checks.js';

const base=(process.argv[2]||process.env.GAME_TEST_URL||'https://creepy-game-heh.vercel.app').replace(/\/$/,'');
console.log(`Checking ${base} …\n`);
const {results,summary}=await runLaunchChecks({base,onResult:r=>process.stdout.write(r.status==='pass'?'.':r.status==='warn'?'!':'X')});
console.log('\n\n'+formatReport(results));
process.exit(summary.ready?0:1);
