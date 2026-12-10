// -----------------------------------------------------------------------------
// One read of the router, normalized.
//
// The raw SRM answers vary between models and firmware versions (a mesh API
// missing on an old RT1900ac, a field renamed...): this module turns them into
// one stable shape the rest of the code relies on. Only the list of devices
// is mandatory; every other part degrades to `null` when the router does not
// provide it, so a partial answer never takes the whole integration down.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'snapshot' });

const round = (value, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const finite = (value) => {
  const number = Number(value);
  return value !== null && value !== undefined && value !== '' && Number.isFinite(number)
    ? number
    : null;
};

/**
 * `AA-BB-CC-dd-ee-ff`, `aa:bb:...` -> `aa:bb:cc:dd:ee:ff`, or null when the
 * value is not a MAC address. The MAC is the platform id of a client device:
 * it must be normalized, or one device would get two external ids.
 */
export function normalizeMac(raw) {
  const hex = String(raw ?? '')
    .toLowerCase()
    .replace(/[^0-9a-f]/g, '');
  if (hex.length !== 12) {
    return null;
  }
  return hex.match(/.{2}/g).join(':');
}

function displayName(device, mac) {
  const hostname = typeof device.hostname === 'string' ? device.hostname.trim() : '';
  // SRM shows "--" for a device that announced no name.
  return hostname && hostname !== '--' ? hostname : mac;
}

export function parseClients(rawDevices) {
  const clients = new Map();
  for (const device of rawDevices) {
    const mac = normalizeMac(device?.mac);
    if (!mac || clients.has(mac)) {
      continue;
    }
    const wireless =
      device.is_wireless === true || String(device.connection ?? '').toLowerCase() === 'wifi';
    clients.set(mac, {
      mac,
      name: displayName(device, mac),
      ip: typeof device.ip_addr === 'string' && device.ip_addr ? device.ip_addr : null,
      online: device.is_online === true,
      wireless,
      band: typeof device.band === 'string' && device.band ? device.band : null,
      signal: wireless ? finite(device.signalstrength) : null,
    });
  }
  return [...clients.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Total router throughput, in Mbit/s. SRM reports bytes per second per
 * interface, plus a `total` entry summing them.
 */
export function parseThroughput(utilization) {
  const interfaces = Array.isArray(utilization?.network) ? utilization.network : [];
  if (interfaces.length === 0) {
    return { downloadMbps: null, uploadMbps: null };
  }
  const total = interfaces.find((entry) => entry.device === 'total');
  const sum = (key) =>
    total
      ? finite(total[key])
      : interfaces.reduce((acc, entry) => acc + (finite(entry[key]) ?? 0), 0);
  const toMbps = (bytesPerSecond) =>
    bytesPerSecond === null ? null : round((bytesPerSecond * 8) / 1_000_000, 2);
  return { downloadMbps: toMbps(sum('rx')), uploadMbps: toMbps(sum('tx')) };
}

export function parseLoad(utilization) {
  const cpu = utilization?.cpu;
  const parts = cpu ? [cpu.user_load, cpu.system_load, cpu.other_load].map(finite) : [];
  const cpuLoad = parts.some((value) => value !== null)
    ? Math.min(
        100,
        parts.reduce((acc, value) => acc + (value ?? 0), 0),
      )
    : null;
  return { cpuLoad, memoryUsage: finite(utilization?.memory?.real_usage) };
}

export function parseInternet(wanStatus) {
  return typeof wanStatus?.wan_connected === 'boolean' ? wanStatus.wan_connected : null;
}

export function parseSystemInfo(info) {
  // Some firmwares answer with the mesh nodes, the primary router first.
  const source = Array.isArray(info?.nodes) && info.nodes.length > 0 ? info.nodes[0] : info;
  const text = (...keys) => {
    for (const key of keys) {
      const value = source?.[key] ?? info?.[key];
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
    return null;
  };
  return {
    model: text('model', 'model_name'),
    serial: text('serial', 'serial_number', 'sn'),
    firmware: text('firmware_ver', 'firmware_version', 'version'),
  };
}

async function optional(label, read) {
  try {
    return await read();
  } catch (err) {
    logger.debug(`${label} unavailable: ${err.message}`);
    return null;
  }
}

/**
 * Read the router. Sequential on purpose: the first call opens the session
 * the others reuse (parallel calls would each log in).
 */
export async function readSnapshot(client) {
  const clients = parseClients(await client.getDevices());
  const utilization = await optional('utilization', () => client.getUtilization());
  const wanStatus = await optional('WAN status', () => client.getWanStatus());
  const info = await optional('system info', () => client.getSystemInfo());
  return {
    readAt: new Date().toISOString(),
    router: parseSystemInfo(info),
    internet: parseInternet(wanStatus),
    ...parseThroughput(utilization),
    ...parseLoad(utilization),
    clients,
  };
}
