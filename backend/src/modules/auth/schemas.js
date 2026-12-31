import { z } from 'zod';
import { NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from '#src/constants/index.js';

export const email = z.string('Enter your email.').trim().toLowerCase().min(1, 'Enter your email.')
  .pipe(z.email('Enter a valid email, like name@example.com.').max(254, 'This email is too long.'));
export const fullName = z.string('Enter your full name.').trim()
  .min(2, 'Enter your full name.').max(NAME_MAX, `Use at most ${NAME_MAX} characters.`);
const newPassword = z.string('Choose a password.')
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);
// Any string is allowed: a malformed token is answered like an unknown one.
const token = z.string('This link is not complete.').max(200, 'This link is not valid.');

export const signup = { body: z.strictObject({ email, password: newPassword, fullName }) };
export const emailOnly = { body: z.strictObject({ email }) };
const password = z.string('Enter your password.').min(1, 'Enter your password.').max(PASSWORD_MAX, 'This password is too long.');
export const login = { body: z.strictObject({ email, password }) };
export const verifyEmail = { body: z.strictObject({ token, password }) };
export const readInvite = { query: z.strictObject({ token }) };
export const resetPassword = { body: z.strictObject({ token, password: newPassword }) };
export const acceptInvite = { body: z.strictObject({ token, password: newPassword, fullName }) };
