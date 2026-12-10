import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  ROUTER_FEATURES,
  buildDiscoveredDevices,
  clientIds,
  findClient,
  routerIds,
  routerStates,
} from '../src/devices/index.js';
import { parseClients } from '../src/srm/snapshot.js';
import { LAPTOP, PHONE, TV } from './helpers.js';

const snapshot = {
  readAt: '2026-12-10T12:00:00.000Z',
  router: { model: 'RT2600ac', serial: '1890PDN123456', firmware: 'SRM 1.3.1-9346' },
  internet: true,
  downloadMbps: 20,
  uploadMbps: 5,
  cpuLoad: 18,
  memoryUsage: 41,
  clients: parseClients([PHONE, LAPTOP, TV]),
};
const context = { routerId: '1890PDN123456', snapshot };

test('the discovery lists the router, then every client', () => {
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, context);
  assert.equal(devices.length, 4);
  assert.equal(devices[0].name, 'Synology RT2600ac');
  assert.equal(devices[0].external_id, 'ext:test-integration:router:1890PDN123456');
  assert.deepEqual(
    devices.slice(1).map((d) => [d.name, d.external_id]),
    [
      ['aa:bb:cc:00:00:03', 'ext:test-integration:client:aabbcc000003'],
      ['laptop', 'ext:test-integration:client:aabbcc000002'],
      ['Pixel-of-Alice', 'ext:test-integration:client:aabbcc000001'],
    ],
  );
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API: external_id prefix,
  // known category/type/unit, and the feature columns Gladys needs.
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, context));
  assert.equal(gladys.fake.discoveredDevices.length, 4);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, context)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('no device is polled by Gladys: the monitor reads the router itself', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, context)) {
    assert.equal(device.poll_frequency, undefined, `${device.name}: polled for nothing`);
  }
});

test('external ids are unique, and a client id does not depend on the MAC notation', () => {
  const gladys = createFakeGladys();
  const ids = buildDiscoveredDevices(gladys, context).map((d) => d.external_id);
  assert.equal(new Set(ids).size, ids.length);
  // The MAC is normalized before it becomes an id.
  const [a] = parseClients([{ mac: 'AA-BB-CC-00-00-01' }]);
  const [b] = parseClients([{ mac: 'aa:bb:cc:00:00:01' }]);
  assert.equal(clientIds(gladys, a.mac).device, clientIds(gladys, b.mac).device);
});

test('a client carries its MAC and IP as params', () => {
  const gladys = createFakeGladys();
  const phone = buildDiscoveredDevices(gladys, context).find((d) => d.name === 'Pixel-of-Alice');
  assert.deepEqual(phone.params, [
    { name: 'mac', value: 'aa:bb:cc:00:00:01' },
    { name: 'ip', value: '192.168.1.20' },
  ]);
});

test('the router name falls back when the model is unknown', () => {
  const gladys = createFakeGladys();
  const [router] = buildDiscoveredDevices(gladys, {
    routerId: '192.168.1.1',
    snapshot: { ...snapshot, router: { model: null, serial: null, firmware: null } },
  });
  assert.equal(router.name, 'Synology SRM router');
  assert.deepEqual(router.params, []);
});

test('router states skip the values the router did not provide', () => {
  const gladys = createFakeGladys();
  const ids = routerIds(gladys, context.routerId);
  const full = routerStates(gladys, { ...context, connectedCount: 2 });
  assert.deepEqual(full, [
    { device_feature_external_id: ids.feature(ROUTER_FEATURES.INTERNET), state: 1 },
    { device_feature_external_id: ids.feature(ROUTER_FEATURES.DOWNLOAD), state: 20 },
    { device_feature_external_id: ids.feature(ROUTER_FEATURES.UPLOAD), state: 5 },
    { device_feature_external_id: ids.feature(ROUTER_FEATURES.CONNECTED_DEVICES), state: 2 },
  ]);
  const partial = routerStates(gladys, {
    ...context,
    snapshot: { ...snapshot, internet: null, downloadMbps: null, uploadMbps: null },
    connectedCount: 0,
  });
  assert.deepEqual(
    partial.map((s) => s.device_feature_external_id),
    [ids.feature(ROUTER_FEATURES.CONNECTED_DEVICES)],
  );
});

test('findClient maps a device external id back to its client', () => {
  const gladys = createFakeGladys();
  const id = clientIds(gladys, 'aa:bb:cc:00:00:02').device;
  assert.equal(findClient(gladys, snapshot, id).name, 'laptop');
  assert.equal(findClient(gladys, snapshot, 'ext:test-integration:client:unknown'), undefined);
  assert.equal(findClient(gladys, null, id), undefined);
});
