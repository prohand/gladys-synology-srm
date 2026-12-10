// -----------------------------------------------------------------------------
// Handlers of the integration, registered on a Gladys client.
//
// Kept apart from index.js so the tests run the whole integration against the
// SDK's fake Gladys (`createFakeGladys()`), with a fake router.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { buildDiscoveredDevices } from './devices/index.js';
import { createMonitor } from './monitor.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] passed to createMonitor (fake router in the tests)
 */
export function registerHandlers(gladys, options = {}) {
  let publishedDevices = '';

  // Publish the devices of the last read in the Discovery screen. Also
  // upserts the params (IP address of a client) of the devices already
  // created; skipped when nothing changed.
  async function publishDevices() {
    if (!monitor.snapshot) return;
    const devices = buildDiscoveredDevices(gladys, {
      routerId: monitor.routerId,
      snapshot: monitor.snapshot,
    });
    const serialized = JSON.stringify(devices);
    if (serialized === publishedDevices) return;
    await gladys.publishDiscoveredDevices(devices);
    publishedDevices = serialized;
  }

  const monitor = createMonitor(gladys, {
    ...options,
    // After every read: publish the devices if the list changed (a new
    // client, a new IP), and nudge the widget, which lists the connected
    // devices, when someone came or left.
    onRead: ({ changed }) => {
      if (changed) refreshWidgets(gladys);
      publishDevices().catch((err) => logger.warn(`Device publication failed: ${err.message}`));
    },
  });

  async function applyConfig(rawConfig) {
    // Re-publish the devices after the next read (reconnection, new router).
    publishedDevices = '';
    monitor.configure(normalizeConfig(rawConfig));
    monitor.start();
  }

  // --- Discovery: read the router, then list its devices --------------------
  gladys.onScanRequest(async () => {
    await monitor.refresh();
    publishedDevices = '';
    await publishDevices();
  });

  // A device just created: its states were never sent, send them now rather
  // than at the next read (publishChangedStates forgot them on creation).
  gladys.onDeviceCreated(async () => {
    await monitor.refresh().catch((err) => logger.warn(`Router read failed: ${err.message}`));
  });

  // --- Configuration screen buttons ----------------------------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(gladys, { fields, monitor }));
  }

  // --- Scene actions ---------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(gladys, { fields, monitor }));
  }

  // --- Dashboard widgets -------------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(gladys, { ...request, monitor }));
    gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, monitor }),
    );
  }

  // --- Configuration updated by the user -------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('Configuration updated');
    await applyConfig(newConfig);
  });

  // --- Connection lifecycle ----------------------------------------------------
  gladys.on('connected', async () => {
    try {
      await applyConfig(await gladys.getConfig());
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
    }
  });

  gladys.on('disconnected', () => monitor.stop());

  return {
    monitor,
    stop: () => monitor.stop(),
  };
}
