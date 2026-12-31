// WCAG contrast of every text and background pair, in every theme, on the plain page and on each wash (Design §10).
import { readdirSync, readFileSync } from 'node:fs';

const WASHES = ['wash-peach', 'wash-blue', 'wash-lavender', 'wash-cream', 'wash-green'];
const COLORS = ['blue', 'green', 'amber', 'red'];
const SOLID = ['surface-solid', 'surface-hover'];
const BEHIND_TEXT = ['page', ...SOLID, 'glass-tile', 'glass-panel'];

/** [colour, backgrounds, least ratio] */
const PAIRS = [
  [['text', 'text-body', 'text-muted', 'blue-text'], BEHIND_TEXT, 4.5],
  [['line-field', 'focus'], ['page', 'surface-solid', 'glass-panel', 'glass-tile'], 3],
  [['on-primary'], ['primary', 'primary-hover'], 4.5],
  [['text'], ['badge', 'highlight'], 4.5],
  [['red-text'], SOLID, 4.5],
  ...COLORS.flatMap((c) => [[[`${c}-text`], [`${c}-tint`], 4.5], [[c], ['surface-solid'], 3]]),
];

function parse(value) {
  if (value.startsWith('#')) return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)).concat(1);
  return value.match(/[\d.]+/g).map(Number);
}
const over = ([r, g, b, a], under) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a)).concat(1);
function luminance(rgb) {
  const [r, g, b] = rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const failures = [];
let checked = 0;
const names = {};
for (const file of readdirSync('src/themes').filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(`src/themes/${file}`, 'utf8');
  names[file] = [...css.matchAll(/--([\w-]+):/g)].map((m) => m[1]).sort().join();
  const token = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6}|rgba?\([^)]+\));/gi)].map(([, k, v]) => [k, parse(v)]));
  const pages = { page: token.page, ...Object.fromEntries(WASHES.map((w) => [w, over(token[w], token.page)])) };
  for (const [colors, backgrounds, least] of PAIRS) for (const color of colors) for (const background of backgrounds) {
    for (const [pageName, page] of Object.entries(pages)) {
      const behind = background === 'page' ? page : over(token[background], page);
      const ratio = contrast(over(token[color], behind), behind);
      checked += 1;
      if (ratio < least) failures.push(`${file}: --${color} on --${background} over ${pageName}: ${ratio.toFixed(2)}, needs ${least}`);
    }
  }
}
if (new Set(Object.values(names)).size > 1) failures.push('The theme files do not set the same variables.');

if (failures.length) {
  console.error([...new Set(failures)].join('\n'));
  process.exit(1);
}
console.log(`Contrast: ${checked} pairs pass in ${Object.keys(names).length} themes`);
