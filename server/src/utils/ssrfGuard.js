import dns from 'node:dns/promises';
import net from 'node:net';
import env from '../config/env.js';
import ApiError from './ApiError.js';

const blockList = new net.BlockList();

// Blocked IPv4 ranges (Section 6.9)
blockList.addSubnet('0.0.0.0', 8, 'ipv4');
blockList.addSubnet('10.0.0.0', 8, 'ipv4');
blockList.addSubnet('100.64.0.0', 10, 'ipv4');
blockList.addSubnet('127.0.0.0', 8, 'ipv4');
blockList.addSubnet('169.254.0.0', 16, 'ipv4');
blockList.addSubnet('172.16.0.0', 12, 'ipv4');
blockList.addSubnet('192.0.0.0', 24, 'ipv4');
blockList.addSubnet('192.168.0.0', 16, 'ipv4');
blockList.addSubnet('198.18.0.0', 15, 'ipv4');
blockList.addSubnet('224.0.0.0', 4, 'ipv4');
blockList.addSubnet('240.0.0.0', 4, 'ipv4');

// Blocked IPv6 ranges (Section 6.9)
blockList.addAddress('::', 'ipv6');
blockList.addAddress('::1', 'ipv6');
blockList.addSubnet('fc00::', 7, 'ipv6');
blockList.addSubnet('fe80::', 10, 'ipv6');
blockList.addSubnet('ff00::', 8, 'ipv6');
blockList.addSubnet('64:ff9b::', 96, 'ipv6');

function unwrapIpv4Mapped(ip) {
  const lower = ip.toLowerCase();

  // Dotted-quad form, e.g. ::ffff:127.0.0.1
  const dottedMatch = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dottedMatch && net.isIP(dottedMatch[1]) === 4) {
    return dottedMatch[1];
  }

  // Hex form produced by Node's URL parser, e.g. ::ffff:7f00:1
  const hexMatch = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16);
    const lo = parseInt(hexMatch[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }

  return null;
}

export function isBlockedIp(rawIp) {
  if (typeof rawIp !== 'string') {
    return true;
  }

  // Strip IPv6 brackets and optional zone id (e.g. fe80::1%eth0)
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0];
  const family = net.isIP(ip);

  if (family === 4) {
    return blockList.check(ip, 'ipv4');
  }

  if (family === 6) {
    const mappedIpv4 = unwrapIpv4Mapped(ip);
    if (mappedIpv4) {
      return blockList.check(mappedIpv4, 'ipv4');
    }

    return blockList.check(ip, 'ipv6');
  }

  return true;
}

export async function assertPublicUrl(rawUrl, options = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, 'URL must start with http:// or https://');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiError(400, 'URL must start with http:// or https://');
  }

  if (parsed.username || parsed.password) {
    throw new ApiError(400, 'URL must not contain credentials');
  }

  const allowPrivateTargets = options.allowPrivateTargets ?? env.allowPrivateTargets;
  if (allowPrivateTargets) {
    return;
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) {
      throw new ApiError(400, 'URL points to a private or blocked address');
    }
    return;
  }

  const lookup = options.lookup || dns.lookup;
  let addresses;
  try {
    addresses = await lookup(hostname, { all: true });
  } catch {
    // Unresolvable hostnames are allowed at create/update; checks will record dns_error.
    return;
  }

  for (const record of addresses) {
    if (isBlockedIp(record.address)) {
      throw new ApiError(400, 'URL points to a private or blocked address');
    }
  }
}
