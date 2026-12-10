// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), registered by index.js with
// `gladys.onSceneAction(key, ...)`.
//
//   - refresh_router: read the router now, and hand its status to the scene;
//   - check_device:   is this device connected to the router right now?
//
// The handlers receive the RESOLVED `fields` and return the declared
// `outputs` (scalars only). Throwing fails the action only: the scene logs it
// and continues. The scene TRIGGERS are fired by the monitor (src/monitor.js).
//
// A read started by an action may fire a trigger (a phone that just left):
// that is a real transition, fired once — a second read finds no new one, so
// a scene cannot loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ROUTER_TYPE, findClient } from './devices/index.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async refresh_router(gladys, { monitor }) {
    logger.info('Scene action refresh_router');
    const snapshot = await monitor.refresh();
    return {
      connected_devices: monitor.presentClients().length,
      // `null` when the router does not report it: the scene sees "unknown".
      internet_connected: snapshot.internet,
      download_rate: snapshot.downloadMbps,
      upload_rate: snapshot.uploadMbps,
    };
  },

  async check_device(gladys, { fields, monitor }) {
    logger.info(`Scene action check_device <- ${fields.device}`);
    if (fields.device.startsWith(gladys.externalId(`${ROUTER_TYPE}:`))) {
      throw new Error('Choose a connected device, not the router itself');
    }
    const snapshot = await monitor.refresh();
    const client = findClient(gladys, snapshot, fields.device);
    if (!client) {
      // The router no longer knows it (removed from its list): not connected.
      const known = gladys.devices?.some((device) => device.external_id === fields.device);
      if (!known) {
        throw new Error(`Unknown device: ${fields.device}`);
      }
      return { connected: false, ip: '' };
    }
    return { connected: monitor.isPresent(client.mac), ip: client.ip ?? '' };
  },
};
