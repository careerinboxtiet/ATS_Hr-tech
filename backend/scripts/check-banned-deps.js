// INV-01: no AI and no paid parser, not even as a dependency of a dependency.
import { readFileSync } from 'node:fs';

const BANNED = /(^|\/)(openai|langchain|cohere-ai|ollama|replicate|affinda|sovren|textkernel|[\w-]*resume-parser[\w-]*)$|(^|node_modules\/)@(anthropic-ai|langchain|mistralai|huggingface)\/|@google\/(generative-ai|genai)$/;

const found = ['package-lock.json', '../frontend/package-lock.json']
  .flatMap((file) => Object.keys(JSON.parse(readFileSync(file, 'utf8')).packages))
  .filter((name) => BANNED.test(name));

if (found.length) {
  console.error(`Banned packages found:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log('Banned package check passed');
