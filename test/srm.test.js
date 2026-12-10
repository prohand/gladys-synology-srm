import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SrmClient, SrmError } from '../src/srm/client.js';
import {
  normalizeMac,
  parseClients,
  parseInternet,
  parseLoad,
  parseSystemInfo,
  parseThroughput,
  readSnapshot,
} from '../src/srm/snapshot.js';
import { CONFIG, LAPTOP, PHONE, TV, createFakeRouter } from './helpers.js';

const newClient = (router, overrides = {}) =>
  new SrmClient({
    host: CONFIG.host,
    port: 8001,
    username: 'admin',
    password: CONFIG.password,
    request: router.request,
    ...overrides,
  });

test('the client logs in once, then sends the session as the id cookie', async () => {
  const router = createFakeRouter();
  const client = newClient(router);
  await client.getDevices();
  await client.getUtilization();
  assert.equal(router.logins, 1);
  const [login, devices, utilization] = router.requests;
  assert.equal(login.url, 'https://192.168.1.1:8001/webapi/auth.cgi');
  assert.equal(login.form.api, 'SYNO.API.Auth');
  assert.equal(login.form.method, 'Login');
  assert.equal(devices.url, 'https://192.168.1.1:8001/webapi/entry.cgi');
  assert.equal(devices.cookie, 'id=sid-1');
  assert.equal(utilization.form.api, 'SYNO.Core.System.Utilization');
});

test('the password travels in the POST body, never in the URL', async () => {
  const router = createFakeRouter();
  await newClient(router).getDevices();
  for (const { url } of router.requests) {
    assert.ok(!url.includes(CONFIG.password), 'no secret in a URL');
  }
});

test('HTTP is used when the user turns HTTPS off', async () => {
  const router = createFakeRouter();
  await newClient(router, { ssl: false, port: 8000 }).getDevices();
  assert.equal(router.requests[0].url, 'http://192.168.1.1:8000/webapi/auth.cgi');
});

test('an expired session is renewed and the call retried once', async () => {
  const router = createFakeRouter();
  const client = newClient(router);
  await client.getDevices();
  router.expireSession();
  const devices = await client.getDevices();
  assert.equal(devices.length, 3);
  assert.equal(router.logins, 2);
});

test('a wrong password is reported with a readable message, without the password', async () => {
  const router = createFakeRouter();
  const client = newClient(router, { password: 'wrong' });
  await assert.rejects(client.getDevices(), (err) => {
    assert.ok(err instanceof SrmError);
    assert.equal(err.code, 400);
    assert.match(err.message, /wrong username or password/);
    assert.ok(!err.message.includes('wrong'.repeat(2)));
    return true;
  });
});

test('an answer that is not the SRM API is refused', async () => {
  const client = newClient({ request: async () => ({ status: 200, body: '<html>' }) });
  await assert.rejects(client.login(), /not the SRM API/);
  const http500 = newClient({ request: async () => ({ status: 500, body: '' }) });
  await assert.rejects(http500.login(), /HTTP 500/);
});

test('the client refuses to start without an address or a password', () => {
  assert.throws(() => new SrmClient({ host: '', password: 'x', port: 8001 }), SrmError);
  assert.throws(() => new SrmClient({ host: 'router', password: '', port: 8001 }), SrmError);
});

test('MAC addresses are normalized whatever their notation', () => {
  assert.equal(normalizeMac('AA:BB:CC:00:00:01'), 'aa:bb:cc:00:00:01');
  assert.equal(normalizeMac('aa-bb-cc-00-00-02'), 'aa:bb:cc:00:00:02');
  assert.equal(normalizeMac('aabbcc000003'), 'aa:bb:cc:00:00:03');
  assert.equal(normalizeMac('not a mac'), null);
  assert.equal(normalizeMac(undefined), null);
});

test('clients are parsed, named and deduplicated', () => {
  const clients = parseClients([PHONE, LAPTOP, TV, { ...PHONE }, { hostname: 'no mac' }]);
  assert.equal(clients.length, 3);
  const phone = clients.find((c) => c.mac === 'aa:bb:cc:00:00:01');
  assert.deepEqual(phone, {
    mac: 'aa:bb:cc:00:00:01',
    name: 'Pixel-of-Alice',
    ip: '192.168.1.20',
    online: true,
    wireless: true,
    band: '5G',
    signal: 72,
  });
  const tv = clients.find((c) => c.mac === 'aa:bb:cc:00:00:03');
  assert.equal(tv.name, 'aa:bb:cc:00:00:03', 'a device without a name is named by its MAC');
  assert.equal(tv.ip, null);
  assert.equal(tv.online, false);
});

test('throughput is converted from bytes per second to Mbit/s', () => {
  assert.deepEqual(
    parseThroughput({ network: [{ device: 'total', rx: 2_500_000, tx: 625_000 }] }),
    { downloadMbps: 20, uploadMbps: 5 },
  );
  // No `total` entry: the interfaces are summed.
  assert.deepEqual(
    parseThroughput({
      network: [
        { device: 'eth0', rx: 1_000_000, tx: 0 },
        { device: 'eth1', rx: 250_000, tx: 125_000 },
      ],
    }),
    { downloadMbps: 10, uploadMbps: 1 },
  );
  assert.deepEqual(parseThroughput(null), { downloadMbps: null, uploadMbps: null });
});

test('load, Internet and system info degrade to null when missing', () => {
  assert.deepEqual(
    parseLoad({ cpu: { user_load: 10, system_load: 5 }, memory: { real_usage: '40' } }),
    { cpuLoad: 15, memoryUsage: 40 },
  );
  assert.deepEqual(parseLoad(null), { cpuLoad: null, memoryUsage: null });
  assert.equal(parseInternet({ wan_connected: false }), false);
  assert.equal(parseInternet({}), null);
  assert.deepEqual(parseSystemInfo(null), { model: null, serial: null, firmware: null });
  assert.deepEqual(parseSystemInfo({ nodes: [{ model: 'MR2200ac', sn: 'X1' }] }), {
    model: 'MR2200ac',
    serial: 'X1',
    firmware: null,
  });
});

test('a snapshot survives a router without the mesh APIs', async () => {
  const router = createFakeRouter();
  router.unavailable.add('SYNO.Mesh.Network.WANStatus');
  router.unavailable.add('SYNO.Mesh.System.Info');
  const snapshot = await readSnapshot(newClient(router));
  assert.equal(snapshot.clients.length, 3);
  assert.equal(snapshot.internet, null);
  assert.equal(snapshot.router.serial, null);
  assert.equal(snapshot.downloadMbps, 20);
  assert.equal(snapshot.cpuLoad, 18);
});

test('a snapshot fails when the list of devices cannot be read', async () => {
  const router = createFakeRouter();
  router.unavailable.add('SYNO.Core.Network.NSM.Device');
  await assert.rejects(readSnapshot(newClient(router)), /API not available/);
});
