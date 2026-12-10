// -----------------------------------------------------------------------------
// Local client of the Synology SRM web API.
//
// SRM exposes the same "webapi" as DSM on the router itself (port 8001 in
// HTTPS, 8000 in HTTP): log in through `auth.cgi` (SYNO.API.Auth), then call
// the APIs through `entry.cgi` with the session id as the `id` cookie. These
// are the endpoints the `synology-srm` Python library — the one Home
// Assistant uses — relies on:
//   - SYNO.Core.Network.NSM.Device  -> the devices known to the router
//   - SYNO.Core.System.Utilization  -> CPU, memory and network throughput
//   - SYNO.Mesh.Network.WANStatus   -> is the Internet connection up
//   - SYNO.Mesh.System.Info         -> model, serial, firmware (best effort)
//
// Requests are POSTed as a form: the password never lands in a URL, hence in
// no access log. The router usually serves a self-signed certificate, so the
// certificate is only checked when the user asks for it (`verify_ssl`).
// -----------------------------------------------------------------------------

import http from 'node:http';
import https from 'node:https';

const REQUEST_TIMEOUT_MS = 10_000;

// Session errors: log in again, then retry the call once.
// 106 session timeout, 107 duplicate login, 119 SID not found.
const SESSION_ERRORS = new Set([106, 107, 119]);

const ERROR_MESSAGES = {
  100: 'unknown error',
  101: 'invalid parameter',
  102: 'API not available on this router',
  103: 'method not available on this router',
  104: 'API version not supported',
  105: 'permission denied (an administrator account is required)',
  106: 'session timeout',
  107: 'session interrupted by a duplicate login',
  119: 'session not found',
  400: 'wrong username or password',
  401: 'account disabled',
  402: 'permission denied',
  403: 'two-step verification required (not supported, use an account without it)',
  404: 'two-step verification failed',
  407: 'blocked IP address (too many failed logins)',
};

export class SrmError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'SrmError';
    this.code = code;
  }
}

/**
 * Default transport: one HTTP(S) POST with a form body, resolved as
 * `{ status, body }`. Injected in the tests, which never touch the network.
 */
export function httpRequest({ url, form, cookie, verifySsl }) {
  const target = new URL(url);
  const body = new URLSearchParams(form).toString();
  const lib = target.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      target,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        // SRM ships a self-signed certificate: checked only on demand.
        rejectUnauthorized: verifySsl,
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }),
        );
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new SrmError('the router did not answer in time')));
    req.on('error', reject);
    req.end(body);
  });
}

export class SrmClient {
  /**
   * @param {object} options
   * @param {string} options.host       router address (IP or hostname)
   * @param {number} options.port       8001 (HTTPS) or 8000 (HTTP) by default on SRM
   * @param {string} options.username   an administrator account
   * @param {string} options.password
   * @param {boolean} options.ssl       HTTPS (default) or HTTP
   * @param {boolean} options.verifySsl check the certificate (off: self-signed)
   * @param {Function} [options.request] transport, see httpRequest
   */
  constructor({ host, port, username, password, ssl = true, verifySsl = false, request }) {
    if (!host) {
      throw new SrmError('the router address is not configured');
    }
    if (!password) {
      throw new SrmError('the router password is not configured');
    }
    this.baseUrl = `${ssl ? 'https' : 'http'}://${host}:${port}/webapi`;
    this.username = username;
    this.password = password;
    this.verifySsl = verifySsl;
    this.request = request ?? httpRequest;
    this.sid = null;
  }

  async #post(endpoint, form) {
    const { status, body } = await this.request({
      url: `${this.baseUrl}/${endpoint}`,
      form,
      cookie: this.sid ? `id=${this.sid}` : undefined,
      verifySsl: this.verifySsl,
    });
    if (status !== 200) {
      throw new SrmError(`the router answered HTTP ${status}`);
    }
    let json;
    try {
      json = JSON.parse(body);
    } catch {
      throw new SrmError('the router answered something that is not the SRM API');
    }
    if (typeof json?.success !== 'boolean') {
      throw new SrmError('the router answered something that is not the SRM API');
    }
    if (!json.success) {
      const code = json.error?.code;
      throw new SrmError(`SRM error ${code}: ${ERROR_MESSAGES[code] ?? 'unknown error'}`, code);
    }
    return json.data ?? {};
  }

  async login() {
    this.sid = null;
    const data = await this.#post('auth.cgi', {
      api: 'SYNO.API.Auth',
      method: 'Login',
      version: '2',
      account: this.username,
      passwd: this.password,
      format: 'sid',
    });
    if (!data.sid) {
      throw new SrmError('the router accepted the login but returned no session');
    }
    this.sid = data.sid;
  }

  /**
   * Call one API of `entry.cgi`, logging in first when needed and once more
   * when the session expired.
   */
  async call(api, method = 'get', version = 1, params = {}) {
    const form = { api, method, version: String(version), ...params };
    if (!this.sid) {
      await this.login();
    }
    try {
      return await this.#post('entry.cgi', form);
    } catch (err) {
      if (!SESSION_ERRORS.has(err.code)) {
        throw err;
      }
      await this.login();
      return this.#post('entry.cgi', form);
    }
  }

  async getDevices() {
    const data = await this.call('SYNO.Core.Network.NSM.Device');
    return Array.isArray(data.devices) ? data.devices : [];
  }

  getUtilization() {
    return this.call('SYNO.Core.System.Utilization');
  }

  getWanStatus() {
    return this.call('SYNO.Mesh.Network.WANStatus');
  }

  getSystemInfo() {
    return this.call('SYNO.Mesh.System.Info');
  }
}
