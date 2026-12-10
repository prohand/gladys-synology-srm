// The whole integration against the SDK's fake Gladys and a fake router.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { clientIds } from '../src/devices/index.js';
import { createMemoryStore } from '../src/store.js';
import { CONFIG, clientFactory, createFakeRouter } from './helpers.js';

const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(t, { config = CONFIG, router = createFakeRouter() } = {}) {
  const gladys = createFakeGladys({ config });
  const app = registerHandlers(gladys, {
    createClient: clientFactory(router),
    store: createMemoryStore(),
  });
  t.after(() => app.stop());
  return { gladys, app, router };
}

test('on connection, the router is read and its devices are published', async (t) => {
  const { gladys, app } = setup(t);
  await gladys.connect();
  await app.monitor.refresh();
  await settle();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.discoveredDevices.length, 4);
  assert.ok(gladys.fake.widgetRefreshes.length > 0, 'the widget is nudged after the first read');
});

test('a scan reads the router and publishes the devices', async (t) => {
  const { gladys } = setup(t);
  await gladys.fake.configUpdated(CONFIG);
  await gladys.fake.scanRequest();
  assert.equal(gladys.fake.discoveredDevices.length, 4);
});

test('a scan without configuration fails with a clear message', async (t) => {
  const { gladys } = setup(t, { config: {} });
  await gladys.fake.configUpdated({});
  await assert.rejects(gladys.fake.scanRequest(), /address and the password/);
});

test('a new IP address is re-published to the Discovery screen', async (t) => {
  const { gladys, app, router } = setup(t);
  await gladys.fake.configUpdated(CONFIG);
  await app.monitor.refresh();
  await settle();
  const publications = () =>
    gladys.fake.requests.filter((r) => r.path.includes('discover') && r.status === 200).length;
  const before = publications();
  await app.monitor.refresh();
  await settle();
  assert.equal(publications(), before, 'nothing changed, nothing re-published');
  router.devices = router.devices.map((d) =>
    d.hostname === 'laptop' ? { ...d, ip_addr: '192.168.1.99' } : d,
  );
  await app.monitor.refresh();
  await settle();
  assert.equal(publications(), before + 1);
  const laptop = gladys.fake.discoveredDevices.find((d) => d.name === 'laptop');
  assert.ok(laptop.params.some((p) => p.name === 'ip' && p.value === '192.168.1.99'));
});

test('a device created in Gladys gets its state right away', async (t) => {
  const { gladys } = setup(t);
  await gladys.fake.configUpdated(CONFIG);
  const phone = clientIds(gladys, 'aa:bb:cc:00:00:01');
  await gladys.fake.deviceCreated({ external_id: phone.device });
  assert.equal(gladys.fake.lastState(phone.feature('presence')), 1);
});
