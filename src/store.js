// -----------------------------------------------------------------------------
// Small persistent state, in the container's only writable volume (/data).
//
// Two things must survive a restart:
//   - the router platform id chosen on the first read, so the router device
//     keeps its external id even if a later firmware stops returning the
//     serial number;
//   - the MAC addresses already seen, so "new device on the network" does not
//     fire for the whole house after every restart.
// Best effort: an unreadable or unwritable file only costs those two things.
// -----------------------------------------------------------------------------

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'store' });

export const DEFAULT_STATE_FILE = process.env.SRM_STATE_FILE ?? '/data/synology-srm.json';

export function createStore(path = DEFAULT_STATE_FILE) {
  return {
    async load() {
      try {
        const raw = JSON.parse(await readFile(path, 'utf8'));
        return {
          routerId: typeof raw.routerId === 'string' ? raw.routerId : null,
          knownMacs: Array.isArray(raw.knownMacs) ? raw.knownMacs.map(String) : [],
        };
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger.warn(`Cannot read ${path}: ${err.message}`);
        }
        return { routerId: null, knownMacs: [] };
      }
    },

    async save(state) {
      try {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, JSON.stringify(state));
      } catch (err) {
        logger.warn(`Cannot write ${path}: ${err.message}`);
      }
    },
  };
}

/** In-memory store, for the tests. */
export function createMemoryStore(initial = {}) {
  let state = { routerId: null, knownMacs: [], ...initial };
  return {
    async load() {
      return structuredClone(state);
    },
    async save(next) {
      state = structuredClone(next);
    },
    get state() {
      return state;
    },
  };
}
