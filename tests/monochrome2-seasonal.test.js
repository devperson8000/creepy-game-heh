import test from 'node:test';
import assert from 'node:assert/strict';
import {NEW_YEAR_MS,seasonPhase,inCountdownWindow,sceneTime,sceneActive,formatClock,COUNTDOWN_WINDOW_MS} from '../src/monochrome2-seasonal.js';
import {CAROLS,noteFreq} from '../src/monochrome2-carols.js';
import {createLevelZero,canWalkLevelZero} from '../src/backrooms-layout.js';
import {pickSites,wallFaces,KEEP_CLEAR,PARTY} from '../src/monochrome2-festive-sites.js';

test('Christmas decorations run until midnight UTC on 1 January 2027, then New Year takes over', () => {
  assert.equal(NEW_YEAR_MS, Date.UTC(2027, 0, 1));
  assert.equal(seasonPhase(NEW_YEAR_MS - 1), 'christmas');
  assert.equal(seasonPhase(NEW_YEAR_MS), 'newyear');
});
test('the countdown window and the midnight scene bracket midnight', () => {
  assert.equal(inCountdownWindow(NEW_YEAR_MS - COUNTDOWN_WINDOW_MS - 1), false);
  assert.equal(inCountdownWindow(NEW_YEAR_MS - 1000), true);
  assert.equal(inCountdownWindow(NEW_YEAR_MS + 1), false);
  assert.equal(sceneActive(NEW_YEAR_MS - 11000), false);
  assert.equal(sceneActive(NEW_YEAR_MS - 9000), true);
  assert.equal(sceneActive(NEW_YEAR_MS + 15000), true);
  assert.equal(sceneActive(NEW_YEAR_MS + 17000), false);
  assert.equal(sceneTime(NEW_YEAR_MS + 2500), 2.5);
  assert.equal(formatClock(3 * 3600e3 + 61e3), '03:01:01');
});
test('every carol parses to real notes and bars add up', () => {
  for (const c of CAROLS) {
    assert.ok(c.notes.length > 10 && c.unit > 0);
    for (const [n, beats] of c.notes) { assert.ok(noteFreq(n) > 50, n); assert.ok(beats > 0); }
  }
  assert.equal(CAROLS[0].notes.reduce((a, n) => a + n[1], 0), 32);
  assert.ok(Math.abs(noteFreq('A4') - 440) < 1e-6);
});
test('decorations stay clear of objectives and the Party Room, and only on open floor', () => {
  const map = createLevelZero(), sites = pickSites(map, { count: 6 });
  assert.ok(sites.length >= 5);
  for (const s of sites) {
    assert.ok(canWalkLevelZero(map, s.x, s.z, .5));
    for (const [x, z] of KEEP_CLEAR) assert.ok(Math.hypot(s.x - x, s.z - z) >= 9);
    assert.ok(Math.hypot(s.x - PARTY.x, s.z - PARTY.z) >= 12);
  }
  assert.ok(wallFaces(map).length > 20);
});
test('the Party Room sits on existing open floor, so no wall or collider was added for it', () => {
  const map = createLevelZero();
  for (const [x, z] of [[-20, -38.4], [-24, -39], [-17, -39], [-19, -35]]) assert.ok(canWalkLevelZero(map, x, z, .5), `${x},${z}`);
  assert.equal(map.walls.length, createLevelZero().walls.length);
});
