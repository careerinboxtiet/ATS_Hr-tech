import argon2 from 'argon2';

const options = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password) => argon2.hash(password, options);

// Checked when there is no account, so a wrong email costs the same time as a wrong password.
const nobody = hashPassword('no account has this password');

export async function verifyPassword(hash, password) {
  const matches = await argon2.verify(hash ?? (await nobody), password);
  return Boolean(hash) && matches;
}
