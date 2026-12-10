import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { clientIds, routerIds } from '../src/devices/index.js';
import { createMemoryStore } from '../src/store.js';
import { CONFIG, clientFactory, createFakeRouter } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const outputsOf = (key) =>
  manifest.scene_actions.find((entry) => entry.key === key).outputs.map((o) => o.key);

async function setup(t, { router = createFakeRouter(), devices = [] } = {}) {
  const gladys = createFakeGladys({ config: CONFIG, devices });
  const app = registerHandlers(gladys, {
    createClient: clientFactory(router),
    store: createMemoryStore(),
  });
  t.after(() => app.stop());
  // Like Gladys: the config and the created devices come with the connection.
  await gladys.connect();
  return { gladys, router };
}

test('refresh_router reads the router and returns the declared outputs', async (t) => {
  const { gladys } = await setup(t);
  const ack = await gladys.fake.sceneAction('refresh_router', {});
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    connected_devices: 2,
    internet_connected: true,
    download_rate: 20,
    upload_rate: 5,
  });
  for (const key of Object.keys(ack.data.outputs)) {
    assert.ok(outputsOf('refresh_router').includes(key), `output ${key} is declared`);
  }
});

test('refresh_router fails the action when the router is unreachable', async (t) => {
  const router = createFakeRouter();
  router.down = true;
  const { gladys } = await setup(t, { router });
  const ack = await gladys.fake.sceneAction('refresh_router', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /ECONNREFUSED/);
});

test('check_device tells whether the chosen device is connected', async (t) => {
  const router = createFakeRouter();
  const { gladys } = await setup(t, { router });
  const phone = clientIds(gladys, 'aa:bb:cc:00:00:01').device;
  const tv = clientIds(gladys, 'aa:bb:cc:00:00:03').device;
  assert.deepEqual(
    (await gladys.fake.sceneAction('check_device', { device: phone })).data.outputs,
    {
      connected: true,
      ip: '192.168.1.20',
    },
  );
  assert.deepEqual((await gladys.fake.sceneAction('check_device', { device: tv })).data.outputs, {
    connected: false,
    ip: '',
  });
  for (const key of ['connected', 'ip']) {
    assert.ok(outputsOf('check_device').includes(key));
  }
});

test('check_device on a created device the router forgot answers "not connected"', async (t) => {
  const gone = 'ext:test-integration:client:001122334455';
  const { gladys } = await setup(t, { devices: [{ external_id: gone }] });
  const ack = await gladys.fake.sceneAction('check_device', { device: gone });
  assert.deepEqual(ack.data.outputs, { connected: false, ip: '' });
});

test('check_device fails on a device that is not a network client', async (t) => {
  const { gladys } = await setup(t);
  const router = routerIds(gladys, '1890PDN123456').device;
  const ack = await gladys.fake.sceneAction('check_device', { device: router });
  assert.equal(ack.success, false);
  assert.match(ack.error, /not the router/);
  const unknown = await gladys.fake.sceneAction('check_device', {
    device: 'ext:test-integration:client:ffffffffffff',
  });
  assert.equal(unknown.success, false);
  assert.match(unknown.error, /Unknown device/);
});

test('the test_connection action describes the router', async (t) => {
  const { gladys } = await setup(t);
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /Synology RT2600ac: 2 device\(s\) online, Internet up/);
  for (const lang of ['fr', 'de', 'es']) {
    assert.ok(ack.data.message[lang], `message in ${lang}`);
  }
});

test('the test_connection action shows why the router cannot be reached', async (t) => {
  const router = createFakeRouter({ password: 'another' });
  const { gladys } = await setup(t, { router });
  const ack = await gladys.fake.action('test_connection', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /wrong username or password/);
  assert.ok(!ack.error.includes(CONFIG.password), 'the password never shows');
});
