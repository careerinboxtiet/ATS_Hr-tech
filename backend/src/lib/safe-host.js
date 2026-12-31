import { lookup } from 'node:dns/promises';
import { BlockList, isIPv4 } from 'node:net';
import { config } from '#src/config/index.js';
import { AppError } from './app-error.js';

/** Everything that is not on the public internet: this machine, private networks, cloud metadata, test and multicast ranges. */
const BLOCKED = new BlockList();
for (const range of ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3']) {
  const [address, bits] = range.split('/');
  BLOCKED.addSubnet(address, Number(bits), 'ipv4');
}
/** Of IPv6 only the public range, without the parts of it that carry an IPv4 address inside. */
const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet('2000::', 3, 'ipv6');
const TUNNELS_V6 = new BlockList();
for (const [address, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]) TUNNELS_V6.addSubnet(address, bits, 'ipv6');

export const isPublicAddress = (address) =>
  (isIPv4(address) ? !BLOCKED.check(address, 'ipv4') : PUBLIC_V6.check(address, 'ipv6') && !TUNNELS_V6.check(address, 'ipv6'));

/**
 * Someone else chose this host name and our server will connect to it, so it may not lead inside our own network.
 * @returns the address that was checked. Connect to that one: the name could lead somewhere else a moment later.
 */
export async function publicAddress(host) {
  // IPv4 first: many servers, and perhaps ours, have no working IPv6.
  const addresses = await lookup(host, { all: true, order: 'ipv4first' });
  if (!config.SMTP_ALLOW_PRIVATE_HOSTS && !addresses.every((a) => isPublicAddress(a.address))) {
    throw new AppError('SMTP_HOST_NOT_ALLOWED', 'This server is on a private network, so we cannot use it.', { fields: { 'smtp.host': 'Use a mail server that can be reached from the internet.' } });
  }
  return addresses[0].address;
}
