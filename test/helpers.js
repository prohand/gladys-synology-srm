// -----------------------------------------------------------------------------
// A fake SRM router for the tests: answers the web API the way a router
// does, through the transport SrmClient accepts. No network.
// -----------------------------------------------------------------------------

import { SrmClient } from '../src/srm/client.js';

export const CONFIG = {
  host: '192.168.1.1',
  password: 'secret-password',
};

export const PHONE = {
  mac: 'AA:BB:CC:00:00:01',
  hostname: 'Pixel-of-Alice',
  ip_addr: '192.168.1.20',
  is_online: true,
  is_wireless: true,
  connection: 'wifi',
  band: '5G',
  signalstrength: 72,
};

export const LAPTOP = {
  mac: 'aa-bb-cc-00-00-02',
  hostname: 'laptop',
  ip_addr: '192.168.1.21',
  is_online: true,
  is_wireless: false,
  connection: 'ethernet',
};

export const TV = {
  mac: 'aabbcc000003',
  hostname: '--',
  ip_addr: '',
  is_online: false,
  is_wireless: false,
};

export function createFakeRouter({
  devices = [PHONE, LAPTOP, TV],
  utilization = {
    cpu: { user_load: 12, system_load: 5, other_load: 1 },
    memory: { real_usage: 41 },
    network: [
      { device: 'total', rx: 2_500_000, tx: 625_000 },
      { device: 'eth0', rx: 2_500_000, tx: 625_000 },
    ],
  },
  wan = { wan_connected: true },
  info = { model: 'RT2600ac', serial: '1890PDN123456', firmware_ver: 'SRM 1.3.1-9346' },
  password = CONFIG.password,
} = {}) {
  const router = {
    devices,
    utilization,
    wan,
    info,
    requests: [],
    logins: 0,
    sid: null,
    unavailable: new Set(), // API names answering "API not available"
    down: false,
    expireSession() {
      router.sid = 'expired';
    },
    async request({ url, form, cookie }) {
      router.requests.push({ url, form, cookie });
      if (router.down) {
        throw Object.assign(new Error('connect ECONNREFUSED 192.168.1.1:8001'), {
          code: 'ECONNREFUSED',
        });
      }
      const reply = (data) => ({ status: 200, body: JSON.stringify({ success: true, data }) });
      const fail = (code) => ({
        status: 200,
        body: JSON.stringify({ success: false, error: { code } }),
      });
      if (url.endsWith('/auth.cgi')) {
        if (form.passwd !== password) return fail(400);
        router.logins += 1;
        router.sid = `sid-${router.logins}`;
        return reply({ sid: router.sid });
      }
      if (!cookie || cookie !== `id=${router.sid}`) return fail(119);
      if (router.unavailable.has(form.api)) return fail(102);
      switch (form.api) {
        case 'SYNO.Core.Network.NSM.Device':
          return reply({ devices: router.devices });
        case 'SYNO.Core.System.Utilization':
          return reply(router.utilization);
        case 'SYNO.Mesh.Network.WANStatus':
          return reply(router.wan);
        case 'SYNO.Mesh.System.Info':
          return reply(router.info);
        default:
          return fail(102);
      }
    },
  };
  return router;
}

/** The createClient option of createMonitor, bound to a fake router. */
export function clientFactory(router) {
  return (config) =>
    new SrmClient({
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
      ssl: config.ssl,
      verifySsl: config.verify_ssl,
      request: router.request,
    });
}
