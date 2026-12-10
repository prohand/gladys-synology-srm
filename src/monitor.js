// -----------------------------------------------------------------------------
// Router monitor: the heart of the integration.
//
// Reads the router at the interval of the config, then from each read:
//   - publishes the states of the devices the user created (router status,
//     presence of each client), only the values that changed;
//   - fires the scene triggers on the transitions (a device connects or
//     leaves, a never-seen device joins, the Internet goes down or back up);
//   - reports the connection to the router in the Configuration screen.
//
// One read serves every device: the Gladys poller (one call per device and
// per minute) would hammer the router with a request per phone. The monitor
// runs its own timer instead, as the SDK README suggests for this case.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { isConfigured } from './config.js';
import { SrmClient, SrmError } from './srm/client.js';
import { readSnapshot } from './srm/snapshot.js';
import { createStore } from './store.js';
import { clientIds, clientPresenceState, routerStates } from './devices/index.js';

const logger = createLogger({ name: 'monitor' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them.
export const SCENE_TRIGGERS = {
  DEVICE_CONNECTED: 'device_connected',
  DEVICE_DISCONNECTED: 'device_disconnected',
  NEW_DEVICE: 'new_device_detected',
  INTERNET_CHANGED: 'internet_connection_changed',
};

export const INTERNET_STATUS = { CONNECTED: 'connected', DISCONNECTED: 'disconnected' };

// A stable value is re-sent this often, so it stays recently dated in Gladys.
const HEARTBEAT_MS = 30 * 60 * 1000;

const NOT_CONFIGURED = {
  en: 'Enter the address and the password of the router.',
  fr: "Saisissez l'adresse et le mot de passe du routeur.",
  de: 'Geben Sie die Adresse und das Passwort des Routers ein.',
  es: 'Introduzca la dirección y la contraseña del router.',
};

function unreachableMessage(err) {
  // The error message carries no secret: SrmClient never puts the password
  // or the session id in one.
  const reason = err.message;
  return {
    en: `Cannot reach the router: ${reason}`,
    fr: `Impossible de joindre le routeur : ${reason}`,
    de: `Router nicht erreichbar: ${reason}`,
    es: `No se puede acceder al router: ${reason}`,
  };
}

export function defaultClientFactory(config) {
  return new SrmClient({
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    ssl: config.ssl,
    verifySsl: config.verify_ssl,
  });
}

export function createMonitor(
  gladys,
  {
    createClient = defaultClientFactory,
    store = createStore(),
    now = () => Date.now(),
    onRead = () => {},
  } = {},
) {
  let config = null;
  let client = null;
  let snapshot = null;
  let routerId = null;
  let knownMacs = null; // Set, loaded from the store on the first read
  let presence = new Map(); // mac -> { present, lastSeen }
  let internet = null;
  let connected = null; // last status sent to setConnectionStatus
  let lastError = null;
  let timer = null;
  let inflight = null;

  async function reportConnection(ok, message) {
    const key = ok ? 'ok' : JSON.stringify(message);
    if (connected === key) return;
    connected = key;
    await gladys
      .setConnectionStatus(ok, message)
      .catch((err) => logger.warn(`setConnectionStatus failed: ${err.message}`));
  }

  async function loadStore() {
    if (knownMacs) return;
    const saved = await store.load();
    routerId = saved.routerId;
    knownMacs = new Set(saved.knownMacs);
  }

  // External ids of the devices the user created: states of a device not
  // created are dropped by Gladys anyway, so they are not even sent.
  function createdDeviceIds() {
    return new Set((gladys.devices ?? []).map((device) => device.external_id));
  }

  function eventData(mac, current) {
    const client = current.clients.find((c) => c.mac === mac);
    return {
      device: clientIds(gladys, mac).device,
      name: client?.name ?? mac,
      mac,
      ip: client?.ip ?? null,
    };
  }

  async function fire(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  async function applySnapshot(current) {
    const firstRead = snapshot === null;
    const timestamp = now();
    const delayMs = config.disconnect_delay * 1000;

    // 1) Presence, with the disconnection delay.
    const nextPresence = new Map();
    const transitions = [];
    const online = new Set(current.clients.filter((c) => c.online).map((c) => c.mac));
    const macs = new Set([...presence.keys(), ...current.clients.map((c) => c.mac)]);
    for (const mac of macs) {
      const before = presence.get(mac);
      const lastSeen = online.has(mac) ? timestamp : (before?.lastSeen ?? null);
      const present = lastSeen !== null && timestamp - lastSeen < Math.max(delayMs, 1);
      nextPresence.set(mac, { present, lastSeen });
      // No transition on the first read: the previous state is unknown.
      if (!firstRead && (before ? before.present !== present : present)) {
        transitions.push({ mac, present });
      }
    }

    // 2) New devices: a MAC never seen, in this run or a previous one. On the
    // very first install (nothing stored yet) the current list is the baseline.
    const newMacs = [];
    const baseline = knownMacs.size === 0 && firstRead;
    for (const client of current.clients) {
      if (!knownMacs.has(client.mac)) {
        knownMacs.add(client.mac);
        if (!baseline) newMacs.push(client.mac);
      }
    }

    // 3) Router id: the serial when the router gives it, the address
    // otherwise; chosen once, then kept (external ids are forever).
    const storeChanged = newMacs.length > 0 || baseline || routerId === null;
    if (routerId === null) {
      routerId = current.router.serial ?? config.host;
    }
    if (storeChanged) {
      await store.save({ routerId, knownMacs: [...knownMacs] });
    }

    const previousInternet = internet;
    internet = current.internet;
    presence = nextPresence;
    snapshot = current;

    // 4) States of the created devices.
    const created = createdDeviceIds();
    const connectedCount = [...presence.values()].filter((p) => p.present).length;
    const states = [
      ...routerStates(gladys, { routerId, snapshot: current, connectedCount }),
      ...[...presence.entries()].map(([mac, p]) => clientPresenceState(gladys, mac, p.present)),
    ].filter((state) => created.has(state.device_feature_external_id.replace(/:[^:]+$/, '')));
    if (states.length > 0) {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    }

    // 5) Scene events, one per transition.
    for (const mac of newMacs) {
      // No `device` filter on this trigger: a new device is not created in
      // Gladys yet, the scene editor could not list it.
      const { device: _device, ...data } = eventData(mac, current);
      await fire(SCENE_TRIGGERS.NEW_DEVICE, data);
    }
    for (const { mac, present } of transitions) {
      await fire(
        present ? SCENE_TRIGGERS.DEVICE_CONNECTED : SCENE_TRIGGERS.DEVICE_DISCONNECTED,
        eventData(mac, current),
      );
    }
    const internetChanged =
      previousInternet !== null && internet !== null && previousInternet !== internet;
    if (internetChanged) {
      await fire(SCENE_TRIGGERS.INTERNET_CHANGED, {
        status: internet ? INTERNET_STATUS.CONNECTED : INTERNET_STATUS.DISCONNECTED,
        connected: internet,
      });
    }

    return {
      changed: firstRead || transitions.length > 0 || newMacs.length > 0 || internetChanged,
    };
  }

  async function doRefresh() {
    if (!config || !isConfigured(config)) {
      await reportConnection(false, NOT_CONFIGURED);
      throw new SrmError(NOT_CONFIGURED.en);
    }
    await loadStore();
    try {
      client ??= createClient(config);
      const current = await readSnapshot(client);
      lastError = null;
      await reportConnection(true);
      const { changed } = await applySnapshot(current);
      onRead({ changed });
      return current;
    } catch (err) {
      lastError = err;
      await reportConnection(false, unreachableMessage(err));
      throw err;
    }
  }

  return {
    /** Apply a (new) configuration: the next read uses it. */
    configure(nextConfig) {
      const routerChanged =
        config &&
        (config.host !== nextConfig.host ||
          config.port !== nextConfig.port ||
          config.ssl !== nextConfig.ssl);
      config = nextConfig;
      client = null; // new credentials, new session
      if (routerChanged) {
        // Another router: its devices have nothing to do with the previous
        // presence, which would fire a burst of false transitions.
        snapshot = null;
        presence = new Map();
        internet = null;
      }
    },

    /** Read the router now. Concurrent callers share the same read. */
    refresh() {
      inflight ??= doRefresh().finally(() => {
        inflight = null;
      });
      return inflight;
    },

    /** Start reading at the configured interval (first read right away). */
    start() {
      this.stop();
      const tick = () =>
        this.refresh().catch((err) => logger.warn(`Router read failed: ${err.message}`));
      tick();
      timer = setInterval(tick, config.poll_frequency * 1000);
      timer.unref?.();
    },

    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },

    /** The last successful read, or null. */
    get snapshot() {
      return snapshot;
    },

    get routerId() {
      return routerId;
    },

    get lastError() {
      return lastError;
    },

    /** Is this client present (connected, or gone less than the delay ago)? */
    isPresent(mac) {
      return presence.get(mac)?.present === true;
    },

    /** The clients currently present, by name. */
    presentClients() {
      return (snapshot?.clients ?? []).filter((c) => presence.get(c.mac)?.present === true);
    },
  };
}
