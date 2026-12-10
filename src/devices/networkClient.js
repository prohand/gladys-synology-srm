// -----------------------------------------------------------------------------
// Device type: a NETWORK CLIENT of the router (phone, computer, TV...).
//
// The Home Assistant integration is a presence tracker: it reports which
// devices are connected to the router. Here every device the router knows is
// offered in the Discovery screen, identified by its MAC address, with a
// presence feature: add the phones of the household to know who is home.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

export const CLIENT_TYPE = 'client';

// Feature key: forever, Gladys stores it.
export const CLIENT_FEATURES = { PRESENCE: 'presence' };

/** Ids of a client, from its normalized MAC (`aa:bb:cc:dd:ee:ff`). */
export function clientIds(gladys, mac) {
  // The colons would clash with the `<device>:<feature>` separator.
  return gladys.externalIds(CLIENT_TYPE, mac.replace(/:/g, ''));
}

export function buildClientDevice(gladys, client) {
  const ids = clientIds(gladys, client.mac);
  return {
    name: client.name,
    external_id: ids.device,
    // Params are upserted on every publication: a new DHCP lease shows up.
    params: [
      { name: 'mac', value: client.mac },
      ...(client.ip ? [{ name: 'ip', value: client.ip }] : []),
    ],
    features: [
      {
        name: 'Connected',
        external_id: ids.feature(CLIENT_FEATURES.PRESENCE),
        category: DEVICE_FEATURE_CATEGORIES.PRESENCE_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

export function clientPresenceState(gladys, mac, present) {
  return {
    device_feature_external_id: clientIds(gladys, mac).feature(CLIENT_FEATURES.PRESENCE),
    state: present ? 1 : 0,
  };
}
