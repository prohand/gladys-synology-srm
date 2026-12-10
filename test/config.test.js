import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, isConfigured, normalizeConfig } from '../src/config.js';

test('normalizeConfig falls back to the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.equal(isConfigured(normalizeConfig()), false);
});

test('normalizeConfig coerces form values', () => {
  const config = normalizeConfig({
    host: ' 192.168.1.1 ',
    port: '8000',
    username: '',
    password: 'p',
    ssl: 'false',
    verify_ssl: 'true',
    poll_frequency: '120',
    disconnect_delay: '0',
  });
  assert.equal(config.host, '192.168.1.1');
  assert.equal(config.port, 8000);
  assert.equal(config.username, 'admin');
  assert.equal(config.ssl, false);
  assert.equal(config.verify_ssl, true);
  assert.equal(config.poll_frequency, 120);
  assert.equal(config.disconnect_delay, 0);
  assert.equal(isConfigured(config), true);
});

test('a pasted URL keeps only the host', () => {
  assert.equal(normalizeConfig({ host: 'https://192.168.1.1:8001/' }).host, '192.168.1.1');
  assert.equal(normalizeConfig({ host: 'router.local:8001' }).host, 'router.local');
  assert.equal(normalizeConfig({ host: '[fd00::1]:8001' }).host, '[fd00::1]');
  assert.equal(normalizeConfig({ host: 'fd00::1' }).host, '[fd00::1]');
});

test('the refresh interval cannot go below 30 seconds', () => {
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 30);
  assert.equal(normalizeConfig({ poll_frequency: 'abc' }).poll_frequency, 60);
});
