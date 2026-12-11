import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import nock from 'nock';
import env from '../src/config/env.js';
import { check } from '../src/services/checker.service.js';

describe('checker.service', () => {
  const originalAllowPrivate = env.allowPrivateTargets;

  beforeEach(() => {
    env.allowPrivateTargets = true;
  });

  afterEach(() => {
    env.allowPrivateTargets = originalAllowPrivate;
  });

  test('C1 returns up with statusCode 200 and non-negative responseTimeMs', async () => {
    nock('https://example.test').get('/ok').reply(200, 'ok');

    const result = await check({ url: 'https://example.test/ok' });

    expect(result.status).toBe('up');
    expect(result.statusCode).toBe(200);
    expect(result.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBeNull();
  });

  test('C2 returns down with unexpected_status on 404', async () => {
    nock('https://example.test').get('/missing').reply(404, 'not found');

    const result = await check({ url: 'https://example.test/missing' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBe(404);
    expect(result.error).toBe('unexpected_status');
  });

  test('C3 returns down with unexpected_status on 301 without Location header', async () => {
    nock('https://example.test').get('/no-location').reply(301);

    const result = await check({ url: 'https://example.test/no-location' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBe(301);
    expect(result.error).toBe('unexpected_status');
  });

  test('C4 returns down on 500 and does not retry HTTP status responses', async () => {
    let calls = 0;
    nock('https://example.test')
      .get('/server-error')
      .times(2)
      .reply(() => {
        calls += 1;
        return [500, 'error'];
      });

    const result = await check({ url: 'https://example.test/server-error' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBe(500);
    expect(result.error).toBe('unexpected_status');
    expect(calls).toBe(1);
  });

  test('C5 returns down with timeout and retries once when both attempts exceed deadline', async () => {
    let calls = 0;
    nock('https://example.test')
      .get('/slow')
      .times(2)
      .delay(1000)
      .reply(() => {
        calls += 1;
        return [200, 'late'];
      });

    const result = await check({ url: 'https://example.test/slow' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBeNull();
    expect(result.responseTimeMs).toBeNull();
    expect(result.error).toBe('timeout');
    expect(calls).toBe(2);
  });

  test('C6 returns down with connection_refused when both attempts fail with ECONNREFUSED', async () => {
    const err = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    nock('https://example.test').get('/refused').times(2).replyWithError(err);

    const result = await check({ url: 'https://example.test/refused' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBeNull();
    expect(result.responseTimeMs).toBeNull();
    expect(result.error).toBe('connection_refused');
  });

  test('C7 returns up when first attempt has a network error and retry returns 200', async () => {
    const err = Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    nock('https://example.test')
      .get('/flaky')
      .replyWithError(err)
      .get('/flaky')
      .reply(200, 'recovered');

    const result = await check({ url: 'https://example.test/flaky' });

    expect(result.status).toBe('up');
    expect(result.statusCode).toBe(200);
    expect(result.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBeNull();
  });

  test('C8 returns down with dns_error on ENOTFOUND', async () => {
    const err = Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' });
    nock('https://example.test').get('/no-dns').times(2).replyWithError(err);

    const result = await check({ url: 'https://example.test/no-dns' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBeNull();
    expect(result.error).toBe('dns_error');
  });

  test('C9 follows 301 redirect (including relative Location) to a 200 page', async () => {
    nock('https://example.test')
      .get('/old')
      .reply(301, '', { Location: '/new' })
      .get('/new')
      .reply(200, 'ok');

    const result = await check({ url: 'https://example.test/old' });

    expect(result.status).toBe('up');
    expect(result.statusCode).toBe(200);
    expect(result.error).toBeNull();
  });

  test('C10 returns down with too_many_redirects on 6 chained redirects', async () => {
    const scope = nock('https://example.test');
    for (let i = 0; i < 6; i += 1) {
      scope.get(`/hop-${i}`).reply(302, '', { Location: `/hop-${i + 1}` });
    }
    scope.get('/hop-6').reply(200, 'done');

    const result = await check({ url: 'https://example.test/hop-0' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBeNull();
    expect(result.error).toBe('too_many_redirects');
  });

  test('C11 blocks redirect to private metadata IP when SSRF guard is enabled', async () => {
    env.allowPrivateTargets = false;

    nock('http://93.184.216.34')
      .get('/')
      .reply(302, '', { Location: 'http://169.254.169.254/' });

    const result = await check({ url: 'http://93.184.216.34/' });

    expect(result.status).toBe('down');
    expect(result.statusCode).toBeNull();
    expect(result.error).toBe('blocked_address');
  });

  test('C12 sends GET request with User-Agent: PingPulse/1.0', async () => {
    let seenMethod = null;
    let seenUserAgent = null;

    nock('https://example.test')
      .get('/ua')
      .reply(function handleReply() {
        seenMethod = this.req.method;
        seenUserAgent = this.req.headers['user-agent'];
        return [200, 'ok'];
      });

    const result = await check({ url: 'https://example.test/ua' });

    expect(result.status).toBe('up');
    expect(seenMethod).toBe('GET');
    expect(seenUserAgent).toBe('PingPulse/1.0');
  });
});
