// -----------------------------------------------------------------------------
// Device catalog.
//
// Two device types, both built from one read of the router (a "snapshot",
// see src/srm/snapshot.js):
//   - router.js        : the router itself (Internet, throughput, load);
//   - networkClient.js : every device the router knows (presence).
// -----------------------------------------------------------------------------

import { buildRouterDevice } from './router.js';
import { buildClientDevice, clientIds } from './networkClient.js';

export { ROUTER_TYPE, ROUTER_FEATURES, routerIds, routerStates } from './router.js';
export { CLIENT_TYPE, CLIENT_FEATURES, clientIds, clientPresenceState } from './networkClient.js';

/**
 * The discovery payload: the router first, then its clients by name.
 */
export function buildDiscoveredDevices(gladys, { routerId, snapshot }) {
  return [
    buildRouterDevice(gladys, { routerId, snapshot }),
    ...snapshot.clients.map((client) => buildClientDevice(gladys, client)),
  ];
}

/** The client of a snapshot behind a device external id, or undefined. */
export function findClient(gladys, snapshot, externalId) {
  return snapshot?.clients.find((client) => clientIds(gladys, client.mac).device === externalId);
}
