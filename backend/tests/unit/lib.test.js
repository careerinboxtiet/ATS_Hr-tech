import { beforeEach, expect, it, vi } from 'vitest';
import { renderTemplate } from '#src/email/templates.js';
import { decrypt, encrypt } from '#src/lib/crypto.js';
import { hit, resetRateLimits, undo } from '#src/lib/rate-window.js';

beforeEach(resetRateLimits);

it('encrypts to a new value each time and reads it back', () => {
  const [a, b] = [encrypt('+91 98765 43210 ₹', 'users.phone'), encrypt('+91 98765 43210 ₹', 'users.phone')];
  expect(a).toMatch(/^v1\.k1\./);
  expect(a).not.toBe(b);
  expect(decrypt(a, 'users.phone')).toBe('+91 98765 43210 ₹');
  expect(encrypt(null, 'x')).toBeNull();
});

it('refuses a value moved to another column, or changed', () => {
  const blob = encrypt('650000', 'applications.current_ctc');
  expect(() => decrypt(blob, 'applications.expected_ctc')).toThrow();
  const parts = blob.split('.');
  parts[4] = Buffer.from('999999').toString('base64url');
  expect(() => decrypt(parts.join('.'), 'applications.current_ctc')).toThrow();
});

it('escapes values in email HTML and keeps line breaks out of the subject', () => {
  const { html, text, subject } = renderTemplate('invite', {
    link: 'https://x.test/?a=1&b="2"', companyName: '<b>Acme</b>\r\nBcc: a@b.c', role: 'hr',
  });
  expect(html).not.toContain('<b>');
  expect(html).toContain('href="https://x.test/?a=1&amp;b=&quot;2&quot;"');
  expect(subject).not.toMatch(/[\r\n]/);
  // Every string has a legacy .link method, which once turned plain lines into "undefined: function link".
  expect(text + html).not.toMatch(/undefined|function/);
});

it('counts in a fixed window and gives back undone uses', () => {
  vi.useFakeTimers();
  expect(hit('k', 2, 60)).toBe(0);
  expect(hit('k', 2, 60)).toBe(0);
  expect(hit('k', 2, 60)).toBe(60);
  undo('k');
  undo('k');
  expect(hit('k', 2, 60)).toBe(0);
  vi.advanceTimersByTime(60_000);
  expect(hit('k', 1, 60)).toBe(0);
  vi.useRealTimers();
});
