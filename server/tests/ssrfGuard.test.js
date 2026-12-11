import { describe, expect, test } from '@jest/globals';
import { assertPublicUrl, isBlockedIp } from '../src/utils/ssrfGuard.js';

describe('ssrfGuard', () => {
  test.each([
    '0.0.0.0',
    '0.0.0.1',
    '10.0.0.1',
    '10.255.255.255',
    '100.64.0.1',
    '100.127.255.255',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.1',
    '192.168.0.1',
    '198.18.0.1',
    '198.19.255.255',
    '224.0.0.1',
    '240.0.0.1',
    '::',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'ff02::1',
    '64:ff9b::1',
  ])('S1 blocks private/reserved IP %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  test.each([
    '8.8.8.8',
    '93.184.216.34',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '2606:4700:4700::1111',
  ])('S2 allows public IP %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });

  test('S3 unwraps and blocks IPv4-mapped IPv6 addresses', () => {
    expect(isBlockedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedIp('::ffff:7f00:1')).toBe(true);
    expect(isBlockedIp('::ffff:169.254.169.254')).toBe(true);
    expect(isBlockedIp('::ffff:10.0.0.1')).toBe(true);
    expect(isBlockedIp('::ffff:8.8.8.8')).toBe(false);
  });

  test('S4 rejects URLs containing credentials', async () => {
    await expect(assertPublicUrl('http://user:pw@example.com')).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL must not contain credentials',
    });
  });

  test('assertPublicUrl blocks private IP literals and allows public IP literals', async () => {
    await expect(assertPublicUrl('http://127.0.0.1')).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL points to a private or blocked address',
    });
    await expect(assertPublicUrl('http://169.254.169.254/latest/meta-data')).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL points to a private or blocked address',
    });
    await expect(assertPublicUrl('http://[::1]/')).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL points to a private or blocked address',
    });
    await expect(assertPublicUrl('http://[::ffff:127.0.0.1]/')).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL points to a private or blocked address',
    });

    await expect(assertPublicUrl('http://93.184.216.34/')).resolves.toBeUndefined();
  });

  test('assertPublicUrl checks DNS lookup results and allows unresolvable hostnames', async () => {
    const blockedLookup = async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.5', family: 4 },
    ];
    await expect(
      assertPublicUrl('https://mixed.example.com', { lookup: blockedLookup }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'URL points to a private or blocked address',
    });

    const failingLookup = async () => {
      const error = new Error('getaddrinfo ENOTFOUND nope.invalid');
      error.code = 'ENOTFOUND';
      throw error;
    };
    await expect(
      assertPublicUrl('https://nope.invalid', { lookup: failingLookup }),
    ).resolves.toBeUndefined();
  });

  test('assertPublicUrl skips IP blocking when allowPrivateTargets is true', async () => {
    await expect(
      assertPublicUrl('http://127.0.0.1:3000', { allowPrivateTargets: true }),
    ).resolves.toBeUndefined();
  });
});
