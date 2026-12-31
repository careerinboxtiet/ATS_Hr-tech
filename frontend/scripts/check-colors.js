// Fails when a colour value is written outside src/themes (Design §2).
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|:\s*(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink)\b/gi;
const files = readdirSync('src', { recursive: true })
  .filter((f) => /\.(css|jsx?)$/.test(f) && !f.startsWith(`themes${sep}`));
const found = files.flatMap((file) =>
  readFileSync(join('src', file), 'utf8').split('\n')
    .flatMap((line, i) => (line.match(COLOR) ?? []).map((color) => `src/${file}:${i + 1}  ${color}`)));

if (found.length) {
  console.error(`Colours belong in src/themes:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`Colours: ${files.length} files hold no direct colour values`);
