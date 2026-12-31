// The 1e-9 absorbs binary float error, such as 68.4999999999 from a true 68.5 (08 §8.2).
export const roundHalfUp = (x) => Math.floor(x + 0.5 + 1e-9);
export const round2 = (x) => Math.floor(x * 100 + 0.5 + 1e-9) / 100;
export const round4 = (x) => Math.floor(x * 10_000 + 0.5 + 1e-9) / 10_000;
