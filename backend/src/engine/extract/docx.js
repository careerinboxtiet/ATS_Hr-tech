import { text as readText } from 'node:stream/consumers';
import { promisify } from 'node:util';
import mammoth from 'mammoth';
import yauzl from 'yauzl';

const LIMITS = { entries: 2000, unpacked: 60 * 1024 * 1024, xml: 20 * 1024 * 1024, headerXml: 1024 * 1024 };
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, name) =>
  (name[0] !== '#' ? ENTITIES[name] ?? all : String.fromCodePoint(name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1)))));

/** Reads paragraphs with their style (08 §3.3). Runs only in the child process. A DOCX has no positions. */
export async function extractDocx(bytes) {
  const buffer = Buffer.from(bytes);
  try {
    // Sizes first: a small file can unpack into gigabytes, and mammoth would try.
    const parts = await readParts(buffer);
    const { value } = await mammoth.convertToHtml({ buffer }, {
      styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh"],
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
    });
    const { paragraphs, links } = readHtml(value);
    const seen = new Set();
    const once = (kind) => parts.filter((p) => p.kind === kind).flatMap((p) => p.paragraphs).filter((t) => !seen.has(t) && seen.add(t))
      .map((text) => ({ text, style: null, bold: false, isList: false, part: kind }));
    return { kind: 'docx', pages: [], docx: { paragraphs: [...once('header'), ...paragraphs, ...once('footer')], links } };
  } catch {
    return { kind: 'docx', pages: [], docx: { paragraphs: [], links: [] }, error: 'damaged' };
  }
}

/** Checks the unpacked sizes and reads the headers and footers. Every part is really unpacked once: yauzl stops when one is larger than it says. */
async function readParts(buffer) {
  const zip = await promisify(yauzl.fromBuffer)(buffer, { lazyEntries: true });
  const parts = [];
  let unpacked = 0;
  if (zip.entryCount > LIMITS.entries) throw new Error('too many entries');
  await new Promise((resolve, reject) => {
    zip.on('error', reject).on('end', resolve).on('entry', (entry) => {
      unpacked += entry.uncompressedSize;
      const name = entry.fileName;
      if (unpacked > LIMITS.unpacked || (name.endsWith('.xml') && entry.uncompressedSize > LIMITS.xml)) return reject(new Error('unpacks too large'));
      const kind = name.match(/^word\/(header|footer)\d*\.xml$/)?.[1];
      zip.openReadStream(entry, (err, stream) => {
        if (err) return reject(err);
        if (!kind || entry.uncompressedSize > LIMITS.headerXml) return stream.on('error', reject).on('end', () => zip.readEntry()).resume();
        readText(stream).then((xml) => { parts.push({ kind, name, paragraphs: xmlParagraphs(xml) }); zip.readEntry(); }, reject);
      });
    });
    zip.readEntry();
  });
  return parts.sort((a, b) => (a.name < b.name ? -1 : 1));
}

const xmlParagraphs = (xml) => (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [])
  .map((p) => decode([...p.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)].map((m) => m[1] ?? '\t').join('')).trim()).filter(Boolean);

/** A minimal walk over mammoth's own HTML. It is only read, never shown. */
function readHtml(html) {
  const paragraphs = [];
  const links = [];
  let current = null;
  let bold = 0;
  let list = 0;
  let row = null; // the cells of the table row being read
  const close = () => {
    if (!current) return;
    const { strong, ...p } = current;
    current = null;
    const text = p.text.replace(/[ \u00A0]+/g, ' ').trim();
    if (text) (row ? row.at(-1) : paragraphs)?.push({ ...p, text, bold: strong >= 0.9 * text.replace(/\s/g, '').length });
  };
  const open = (style) => { close(); current = { text: '', strong: 0, style, isList: list > 0, part: 'body' }; };
  for (const [, slash, tag, attributes, text] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      if (!current) open(null);
      const value = decode(text);
      current.text += value;
      if (bold) current.strong += value.replace(/\s/g, '').length;
    } else if (/^(p|h[1-6]|li)$/.test(tag)) {
      if (slash) close();
      else if (tag !== 'li' || !current) open(/^h/.test(tag) ? tag : null);
    } else if (tag === 'strong' || tag === 'b') bold += slash ? -1 : 1;
    else if (tag === 'ul' || tag === 'ol') { if (!slash) close(); list += slash ? -1 : 1; } 
    else if (tag === 'br') { const style = current?.style ?? null; open(style); }
    else if (tag === 'a' && !slash) { const href = attributes.match(/href="([^"]*)"/)?.[1]; if (href) links.push({ url: decode(href).slice(0, 500) }); }
    else if (tag === 'tr') {
      close();
      if (!slash) row = [];
      else if (row) { paragraphs.push(...joinRow(row)); row = null; }
    } else if ((tag === 'td' || tag === 'th') && !slash) { close(); row?.push([]); }
  }
  close();
  return { paragraphs, links };
}

/** One short paragraph per cell is a table row. Longer cells are a page layout, read one after the other. */
function joinRow(cells) {
  const filled = cells.filter((c) => c.length);
  if (filled.length > 1 && filled.every((c) => c.length === 1)) {
    return [{ ...filled[0][0], text: filled.map((c) => c[0].text).join('\t'), bold: filled.every((c) => c[0].bold), isList: false }];
  }
  return filled.flat();
}
