// -----------------------------------------------------------------------------
// Device type: the SRM ROUTER itself.
//
// Its features are the router status: Internet connection, total download and
// upload throughput, and how many devices are connected. They are refreshed by
// the monitor (src/monitor.js) on every read of the router, not by the Gladys
// poller: one read feeds the router and every connected device at once.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

export const ROUTER_TYPE = 'router';

// Feature keys: forever, Gladys stores them.
export const ROUTER_FEATURES = {
  INTERNET: 'internet',
  DOWNLOAD: 'download',
  UPLOAD: 'upload',
  CONNECTED_DEVICES: 'connected-devices',
};

// Highest rate of the SRM range (10 GbE WAN on the RT6600ax).
const MAX_RATE_MBPS = 10_000;
// Synology documents up to ~100 devices per router, more with a mesh.
const MAX_CONNECTED_DEVICES = 1000;

export function routerIds(gladys, routerId) {
  return gladys.externalIds(ROUTER_TYPE, routerId);
}

export function buildRouterDevice(gladys, { routerId, snapshot }) {
  const ids = routerIds(gladys, routerId);
  const { model, serial, firmware } = snapshot.router;
  const params = [
    model && { name: 'model', value: model },
    serial && { name: 'serial', value: serial },
    firmware && { name: 'firmware', value: firmware },
  ].filter(Boolean);
  const rate = (name, key) => ({
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.DATARATE,
    type: DEVICE_FEATURE_TYPES.DATARATE.RATE,
    unit: DEVICE_FEATURE_UNITS.MEGABITS_PER_SECOND,
    min: 0,
    max: MAX_RATE_MBPS,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  });
  return {
    name: model ? `Synology ${model}` : 'Synology SRM router',
    external_id: ids.device,
    params,
    features: [
      {
        // No "connectivity" category in Gladys: a read-only binary switch
        // keeps the 0/1 history and the "device state" scene trigger.
        name: 'Internet connection',
        external_id: ids.feature(ROUTER_FEATURES.INTERNET),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      rate('Download rate', ROUTER_FEATURES.DOWNLOAD),
      rate('Upload rate', ROUTER_FEATURES.UPLOAD),
      {
        name: 'Connected devices',
        external_id: ids.feature(ROUTER_FEATURES.CONNECTED_DEVICES),
        category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        min: 0,
        max: MAX_CONNECTED_DEVICES,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

/**
 * The router states of one read. A value the router did not provide is not
 * published (rather than a misleading 0).
 */
export function routerStates(gladys, { routerId, snapshot, connectedCount }) {
  const ids = routerIds(gladys, routerId);
  const values = {
    [ROUTER_FEATURES.INTERNET]: snapshot.internet === null ? null : snapshot.internet ? 1 : 0,
    [ROUTER_FEATURES.DOWNLOAD]: snapshot.downloadMbps,
    [ROUTER_FEATURES.UPLOAD]: snapshot.uploadMbps,
    [ROUTER_FEATURES.CONNECTED_DEVICES]: connectedCount,
  };
  return Object.entries(values)
    .filter(([, state]) => state !== null && state !== undefined)
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}
