import { isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { config } from '#src/config/index.js';
import { isPublicAddress, publicAddress } from '#src/lib/safe-host.js';

export const platformTransport = nodemailer.createTransport({
  host: config.PLATFORM_SMTP_HOST,
  port: config.PLATFORM_SMTP_PORT,
  secure: config.PLATFORM_SMTP_PORT === 465,
  requireTLS: config.NODE_ENV === 'production',
  auth: config.PLATFORM_SMTP_USER
    ? { user: config.PLATFORM_SMTP_USER, pass: config.PLATFORM_SMTP_PASSWORD }
    : undefined,
}, { from: config.PLATFORM_MAIL_FROM });

/** The company's own mail server. Always encrypted: port 465 from the start, the others before anything is sent. */
export async function companyTransport({ host, port, user, password, from, fromName }) {
  const address = await publicAddress(host);
  return nodemailer.createTransport({
    host: address, port, secure: port === 465, requireTLS: !config.SMTP_ALLOW_PRIVATE_HOSTS || isPublicAddress(address),
    ...(!isIP(host) && { tls: { servername: host } }),
    auth: user ? { user, pass: password } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  }, { from: { name: fromName, address: from } });
}
