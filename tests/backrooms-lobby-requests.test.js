import test from 'node:test';
import assert from 'node:assert/strict';
import { createLobbyClient } from '../src/lobby-client.js';
import { readFileSync } from 'node:fs';

test('a closing tab sends one keepalive leave with the player token', async t => {
  const sent = [];
  const channel = () => ({ on() { return this; }, subscribe(cb) { queueMicrotask(() => cb('SUBSCRIBED')); return this; }, async send() {} });
  const client = createLobbyClient({ url: 'https://x.test', key: 'k', fetch: async (u, o) => { sent.push([u, o]); },
    client: { auth: { async signInAnonymously() { return { data: { user: { id: 'u' }, session: { access_token: 'tok' } } }; } },
      async rpc(name) { return { data: name === 'game_directory' ? [] : null, error: null }; }, channel, async removeChannel() {} } });
  t.after(() => client.close());
  assert.equal(client.abandon(), false);
  await client.connect();
  assert.equal(client.abandon(), true);
  assert.equal(sent.length, 1);
  assert.match(sent[0][0], /rpc\/game_leave$/);
  assert.equal(sent[0][1].keepalive, true);
  assert.equal(sent[0][1].headers.Authorization, 'Bearer tok');
});

test('requests are handled before either waiting view and only public ones are auto-approved', () => {
  const source = readFileSync(new URL('../src/backrooms-lobby.js', import.meta.url), 'utf8');
  assert.match(source, /handleRequests\(\);if\(stage\)/);
  assert.match(source, /if\(!meta\|\|meta\.friendsOnly\)return;/);
});
