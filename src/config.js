// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module only provides the defaults
// and normalizes the received object (a form may send numbers as strings), so
// the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in
// the `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  host: '',
  // SRM serves its web API on 8001 in HTTPS and 8000 in HTTP.
  port: 8001,
  username: 'admin',
  password: '',
  ssl: true,
  // SRM ships a self-signed certificate: checking it fails out of the box.
  verify_ssl: false,
  // Seconds between two reads of the router.
  poll_frequency: 60,
  // Seconds a device must stay offline before it is reported as gone: phones
  // put their Wi-Fi to sleep, and would otherwise "leave" every few minutes.
  disconnect_delay: 180,
};

export const MIN_POLL_FREQUENCY = 30;

const toNumber = (value, fallback, min, max) => {
  const number = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
};

const toBoolean = (value, fallback) => {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return fallback;
};

// A pasted URL ("https://192.168.1.1:8001/") keeps only the host; a bracketed
// IPv6 address ("[fd00::1]:8001") keeps its brackets, the URL needs them.
function cleanHost(raw) {
  const host = (typeof raw === 'string' ? raw.trim() : '')
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/.*$/, '');
  if (host.startsWith('[')) {
    return host.replace(/\]:\d+$/, ']');
  }
  // One colon: host:port. More: a bare IPv6 address, bracketed for the URL.
  const colons = (host.match(/:/g) ?? []).length;
  if (colons === 1) return host.replace(/:\d*$/, '');
  if (colons > 1) return `[${host}]`;
  return host;
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    host: cleanHost(raw.host),
    port: Math.round(toNumber(raw.port, DEFAULT_CONFIG.port, 1, 65535)),
    username:
      typeof raw.username === 'string' && raw.username.trim()
        ? raw.username.trim()
        : DEFAULT_CONFIG.username,
    password: typeof raw.password === 'string' ? raw.password : '',
    ssl: toBoolean(raw.ssl, DEFAULT_CONFIG.ssl),
    verify_ssl: toBoolean(raw.verify_ssl, DEFAULT_CONFIG.verify_ssl),
    poll_frequency: toNumber(
      raw.poll_frequency,
      DEFAULT_CONFIG.poll_frequency,
      MIN_POLL_FREQUENCY,
      3600,
    ),
    disconnect_delay: toNumber(raw.disconnect_delay, DEFAULT_CONFIG.disconnect_delay, 0, 3600),
  };
}

/** True once the user filled in what a connection needs. */
export function isConfigured(config) {
  return Boolean(config.host && config.password);
}
