import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '#src/config/index.js';

const keys = config.FIELD_ENCRYPTION_KEYS;
const emailHashKey = Buffer.from(config.EMAIL_HASH_KEY, 'base64');
const sessionSecret = Buffer.from(config.SESSION_SECRET, 'base64');

/**
 * AES-256-GCM. `aad` is "<table>.<column>", so a value copied into another column will not decrypt.
 * Format: v1.<key id>.<iv>.<tag>.<ciphertext>
 */
export function encrypt(value, aad) {
  if (value === null || value === undefined) return null;
  const [{ id, key }] = keys;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return ['v1', id, ...[iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url'))].join('.');
}

export function decrypt(blob, aad) {
  if (blob === null || blob === undefined) return null;
  const [version, id, iv, tag, body] = blob.split('.');
  const key = keys.find((k) => k.id === id)?.key;
  if (version !== 'v1' || !key) throw new Error('Cannot decrypt: unknown version or key id');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'), { authTagLength: 16 })
    .setAAD(Buffer.from(aad))
    .setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
}

export const normalizeEmail = (email) => email.trim().toLowerCase();
export const emailHash = (email) => createHmac('sha256', emailHashKey).update(normalizeEmail(email)).digest('hex');

export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export const csrfToken = (sessionToken) =>
  createHmac('sha256', sessionSecret).update(sessionToken).digest('base64url');

export function safeEqual(a, b) {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
}
