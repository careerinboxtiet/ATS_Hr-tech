// One process per uploaded file, killed after use. Started by lib/extract.js with no secrets, 256 MB, no write access
// and read access to the engine, its packages and this one file only.
// ponytail: Node cannot block network sockets here. pdf.js is told to fetch nothing. If the security review wants a hard
// block, run this file in a container with network_mode: none (04 §9).
import { readFile } from 'node:fs/promises';

process.once('message', async ({ path, mimeType }) => {
  const bytes = await readFile(path);
  const result = mimeType === 'application/pdf'
    ? await (await import('./pdf.js')).extractPdf(bytes)
    : await (await import('./docx.js')).extractDocx(bytes);
  process.send(result, () => process.disconnect());
});
