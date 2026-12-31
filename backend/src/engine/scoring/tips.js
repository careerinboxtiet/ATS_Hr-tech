import { by } from '../text/tokens.js';

/** Biggest gain first, then a fixed order, so the list never shuffles (08 §7.2). `gain` is null when there is no number to show. */
export const orderTips = (tips) =>
  tips.map((tip) => ({ ...tip, gain: tip.gain > 0 ? tip.gain : null }))
    .toSorted(by((t) => -(t.gain ?? 0), (t) => t.key, (t) => t.location?.start ?? Infinity, (t) => t.skill ?? t.keyword ?? ''));
