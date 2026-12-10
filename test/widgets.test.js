import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { createMemoryStore } from '../src/store.js';
import { ROUTER_OVERVIEW_WIDGET } from '../src/widgets.js';
import { CONFIG, clientFactory, createFakeRouter } from './helpers.js';

async function setup(t, { router = createFakeRouter(), config = CONFIG } = {}) {
  const gladys = createFakeGladys({ config });
  const app = registerHandlers(gladys, {
    createClient: clientFactory(router),
    store: createMemoryStore(),
  });
  t.after(() => app.stop());
  await gladys.fake.configUpdated(config);
  const get = async () => {
    const ack = await gladys.fake.widgetGet(ROUTER_OVERVIEW_WIDGET, {
      settings: {},
      language: 'en',
      units: 'metric',
    });
    assert.equal(ack.success, true);
    return ack.data.content;
  };
  return { gladys, router, app, get };
}

const ofType = (content, type) => content.components.filter((c) => c.type === type);

test('before the first read, the widget explains what it waits for', async (t) => {
  const { get } = await setup(t, { config: {} });
  const content = await get();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(ofType(content, 'text')[0].text.en, /Waiting for the first read/);
});

test('the router overview is rendered exactly as sent', async (t) => {
  const { app, get } = await setup(t);
  await app.monitor.refresh();
  const content = await get();
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const tiles = ofType(content, 'value');
  assert.deepEqual(
    tiles.map((tile) => tile.value),
    [20, 5, 2],
  );
  const [list] = ofType(content, 'card-list');
  assert.deepEqual(
    list.items.map((item) => item.title),
    ['laptop', 'Pixel-of-Alice'],
  );
  const [status] = ofType(content, 'status');
  assert.equal(status.items[0].value.en, 'Connected');
  assert.equal(status.items[3].value, 'RT2600ac');
});

test('a router with many clients, no Internet and no utilization stays valid', async (t) => {
  const devices = Array.from({ length: 12 }, (_, i) => ({
    mac: `00:11:22:33:44:${String(i).padStart(2, '0')}`,
    hostname: `device-${i}`,
    is_online: true,
    is_wireless: i % 2 === 0,
  }));
  const router = createFakeRouter({ devices, utilization: {}, wan: { wan_connected: false } });
  const { app, get } = await setup(t, { router });
  await app.monitor.refresh();
  const content = await get();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(ofType(content, 'card-list')[0].items.length, 8);
  assert.match(ofType(content, 'text')[0].text.en, /4 more/);
  assert.equal(ofType(content, 'status')[0].items[0].value.en, 'Disconnected');
});

test('nobody connected: the widget says so', async (t) => {
  const router = createFakeRouter({ devices: [] });
  const { app, get } = await setup(t, { router });
  await app.monitor.refresh();
  const content = await get();
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(ofType(content, 'text')[0].text.en, /No device connected/);
});

test('the refresh button reads the router again', async (t) => {
  const { gladys, router } = await setup(t);
  const before = router.requests.length;
  const ack = await gladys.fake.widgetAction(ROUTER_OVERVIEW_WIDGET, 'refresh', {}, {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, 'Router read again.');
  assert.ok(router.requests.length > before);
});

test('an unknown widget action is refused', async (t) => {
  const { gladys } = await setup(t);
  const ack = await gladys.fake.widgetAction(ROUTER_OVERVIEW_WIDGET, 'reboot', {}, {});
  assert.equal(ack.success, false);
});
