import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { createMonitor, SCENE_TRIGGERS } from '../src/monitor.js';
import { createMemoryStore } from '../src/store.js';
import { ROUTER_FEATURES, clientIds, routerIds } from '../src/devices/index.js';
import { CONFIG, LAPTOP, PHONE, clientFactory, createFakeRouter } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

const PHONE_MAC = 'aa:bb:cc:00:00:01';

function setup({ config = {}, store = createMemoryStore(), router = createFakeRouter() } = {}) {
  let clock = Date.parse('2026-12-10T12:00:00Z');
  const gladys = createFakeGladys();
  const monitor = createMonitor(gladys, {
    createClient: clientFactory(router),
    store,
    now: () => clock,
  });
  monitor.configure(normalizeConfig({ ...CONFIG, ...config }));
  return {
    gladys,
    monitor,
    router,
    store,
    advance: (seconds) => {
      clock += seconds * 1000;
    },
    // Pretend the user created these devices in Gladys.
    create(...externalIds) {
      gladys.devices = externalIds.map((external_id) => ({ external_id }));
    },
    eventsOf: (key) => gladys.fake.sceneEvents.filter((event) => event.key === key),
  };
}

test('the first read sets the baseline: no scene event, connection reported', async () => {
  const { gladys, monitor } = setup();
  await monitor.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0, 'nothing happened yet');
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(monitor.routerId, '1890PDN123456', 'the serial is the router platform id');
  assert.deepEqual(
    monitor.presentClients().map((c) => c.name),
    ['laptop', 'Pixel-of-Alice'],
  );
});

test('only the states of the devices created in Gladys are published', async () => {
  const { gladys, monitor, create } = setup();
  const router = routerIds(gladys, '1890PDN123456');
  const phone = clientIds(gladys, PHONE_MAC);
  create(router.device, phone.device);
  await monitor.refresh();
  assert.equal(gladys.fake.lastState(router.feature(ROUTER_FEATURES.INTERNET)), 1);
  assert.equal(gladys.fake.lastState(router.feature(ROUTER_FEATURES.DOWNLOAD)), 20);
  assert.equal(gladys.fake.lastState(router.feature(ROUTER_FEATURES.UPLOAD)), 5);
  assert.equal(gladys.fake.lastState(router.feature(ROUTER_FEATURES.CONNECTED_DEVICES)), 2);
  assert.equal(gladys.fake.lastState(phone.feature('presence')), 1);
  const laptop = clientIds(gladys, 'aa:bb:cc:00:00:02');
  assert.equal(gladys.fake.lastState(laptop.feature('presence')), undefined, 'not created');
});

test('an unchanged value is not published again', async () => {
  const { gladys, monitor, create } = setup();
  create(clientIds(gladys, PHONE_MAC).device);
  await monitor.refresh();
  const count = gladys.fake.states.length;
  await monitor.refresh();
  assert.equal(gladys.fake.states.length, count);
});

test('a device leaves only after the disconnection delay, then comes back', async () => {
  const { gladys, monitor, router, advance, create, eventsOf } = setup({
    config: { disconnect_delay: 180 },
  });
  const phone = clientIds(gladys, PHONE_MAC);
  create(phone.device);
  await monitor.refresh();

  router.devices = [{ ...PHONE, is_online: false }, LAPTOP];
  advance(60);
  await monitor.refresh();
  assert.equal(monitor.isPresent(PHONE_MAC), true, 'still within the delay');
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_DISCONNECTED).length, 0);

  advance(150);
  await monitor.refresh();
  assert.equal(monitor.isPresent(PHONE_MAC), false);
  assert.equal(gladys.fake.lastState(phone.feature('presence')), 0);
  const [left] = eventsOf(SCENE_TRIGGERS.DEVICE_DISCONNECTED);
  assert.deepEqual(left.data, {
    device: phone.device,
    name: 'Pixel-of-Alice',
    mac: PHONE_MAC,
    ip: '192.168.1.20',
  });

  advance(60);
  await monitor.refresh();
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_DISCONNECTED).length, 1, 'one event per transition');

  router.devices = [PHONE, LAPTOP];
  advance(60);
  await monitor.refresh();
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_CONNECTED).length, 1);
  assert.equal(gladys.fake.lastState(phone.feature('presence')), 1);
});

test('a device missing from the list of the router counts as offline', async () => {
  const { monitor, router, advance, eventsOf } = setup({ config: { disconnect_delay: 0 } });
  await monitor.refresh();
  router.devices = [LAPTOP];
  advance(60);
  await monitor.refresh();
  assert.equal(monitor.isPresent(PHONE_MAC), false);
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_DISCONNECTED).length, 1);
});

test('a never-seen device fires new_device_detected and device_connected', async () => {
  const { monitor, router, advance, eventsOf, store } = setup();
  await monitor.refresh();
  router.devices = [
    ...router.devices,
    { mac: '11:22:33:44:55:66', hostname: 'guest', is_online: true },
  ];
  advance(60);
  await monitor.refresh();
  const [joined] = eventsOf(SCENE_TRIGGERS.NEW_DEVICE);
  assert.equal(joined.data.name, 'guest');
  assert.equal(joined.data.mac, '11:22:33:44:55:66');
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_CONNECTED).length, 1);
  assert.ok(store.state.knownMacs.includes('11:22:33:44:55:66'), 'remembered across restarts');
});

test('after a restart, only the devices never seen before are new', async () => {
  const store = createMemoryStore({
    routerId: 'stored-router-id',
    knownMacs: ['aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:02'],
  });
  const { monitor, eventsOf } = setup({ store });
  await monitor.refresh();
  const news = eventsOf(SCENE_TRIGGERS.NEW_DEVICE);
  assert.deepEqual(
    news.map((event) => event.data.mac),
    ['aa:bb:cc:00:00:03'],
  );
  assert.equal(monitor.routerId, 'stored-router-id', 'the stored router id is kept');
  assert.equal(
    eventsOf(SCENE_TRIGGERS.DEVICE_CONNECTED).length,
    0,
    'no transition on a first read',
  );
});

test('the router id falls back to the address when the router gives no serial', async () => {
  const router = createFakeRouter({ info: {} });
  const { monitor } = setup({ router });
  await monitor.refresh();
  assert.equal(monitor.routerId, CONFIG.host);
});

test('the Internet going down and back fires internet_connection_changed', async () => {
  const { monitor, router, eventsOf } = setup();
  await monitor.refresh();
  router.wan = { wan_connected: false };
  await monitor.refresh();
  router.wan = { wan_connected: true };
  await monitor.refresh();
  assert.deepEqual(
    eventsOf(SCENE_TRIGGERS.INTERNET_CHANGED).map((event) => event.data),
    [
      { status: 'disconnected', connected: false },
      { status: 'connected', connected: true },
    ],
  );
});

test('every scene event only carries keys its trigger declares', async () => {
  const { gladys, monitor, router, advance } = setup({ config: { disconnect_delay: 0 } });
  await monitor.refresh();
  router.devices = [LAPTOP, { mac: '11:22:33:44:55:66', hostname: 'guest', is_online: true }];
  router.wan = { wan_connected: false };
  advance(60);
  await monitor.refresh();
  const fired = new Set(gladys.fake.sceneEvents.map((event) => event.key));
  assert.deepEqual([...fired].sort(), Object.values(SCENE_TRIGGERS).sort(), 'all four fired');
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    assert.ok(trigger, `${key} is declared`);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `${key}: data.${name} primitive`);
    }
  }
  const status = manifest.scene_triggers
    .find((entry) => entry.key === SCENE_TRIGGERS.INTERNET_CHANGED)
    .fields.find((field) => field.key === 'status');
  const [internet] = gladys.fake.sceneEvents.filter(
    (event) => event.key === SCENE_TRIGGERS.INTERNET_CHANGED,
  );
  assert.ok(status.options.some((option) => option.value === internet.data.status));
});

test('an unreachable router is reported in the Configuration screen, then recovered', async () => {
  const { gladys, monitor, router } = setup();
  router.down = true;
  await assert.rejects(monitor.refresh(), /ECONNREFUSED/);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Cannot reach the router/);
  assert.ok(gladys.fake.connectionStatus.message.fr);
  router.down = false;
  await monitor.refresh();
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a missing configuration is reported, without calling the router', async () => {
  const { gladys, monitor, router } = setup({ config: { host: '', password: '' } });
  await assert.rejects(monitor.refresh(), /address and the password/);
  assert.equal(router.requests.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
});

test('concurrent refreshes share one read of the router', async () => {
  const { monitor, router } = setup();
  await Promise.all([monitor.refresh(), monitor.refresh(), monitor.refresh()]);
  const deviceCalls = router.requests.filter(
    (request) => request.form.api === 'SYNO.Core.Network.NSM.Device',
  );
  assert.equal(deviceCalls.length, 1);
});

test('switching to another router resets the presence instead of firing a burst', async () => {
  const { monitor, router, eventsOf } = setup();
  await monitor.refresh();
  router.devices = [];
  monitor.configure(normalizeConfig({ ...CONFIG, host: '192.168.2.1' }));
  await monitor.refresh();
  assert.equal(eventsOf(SCENE_TRIGGERS.DEVICE_DISCONNECTED).length, 0);
});

test('start reads right away and at the configured interval, stop ends it', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { monitor, router } = setup({ config: { poll_frequency: 60 } });
  const reads = () =>
    router.requests.filter((request) => request.form.api === 'SYNO.Core.Network.NSM.Device').length;
  monitor.start();
  await monitor.refresh();
  assert.equal(reads(), 1);
  t.mock.timers.tick(60_000);
  await monitor.refresh();
  assert.equal(reads(), 2);
  monitor.stop();
  t.mock.timers.tick(120_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(reads(), 2, 'no read after stop');
});
