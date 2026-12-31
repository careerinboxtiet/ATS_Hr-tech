// Draws the golden resumes and writes their labels: node tests/golden/make.js [id part | --labels]
// Needs the frontend's Playwright and, for the locked files, Python with pypdf. Run it only when people.js or cases.js change:
// a redrawn file has new bytes even when it looks the same.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { crc32 } from 'node:zlib';
import { normalize } from '#src/engine/text/tokens.js';
import { loadReferenceData } from '../../seeds/data/load.js';
import { cases } from './cases.js';
import { people } from './people.js';

const here = (path) => new URL(path, import.meta.url);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HEADINGS = { summary: 'SUMMARY', experience: 'WORK EXPERIENCE', internship: 'INTERNSHIPS', projects: 'PROJECTS', education: 'EDUCATION', certifications: 'CERTIFICATIONS', skills: 'SKILLS', personal: 'PERSONAL DETAILS' };
const MARK = /\{([^:}]+)(?::([^}]+))?\}/g;
const aliases = new Map(loadReferenceData().skills.flatMap((k) => k.aliases.map((a) => [a.normalized, k.name])));
/** The skill list's own name for a marked word. A mark that is not in the list is a mistake in people.js. */
const skillName = (word) => aliases.get(normalize(word)) ?? (() => { throw new Error(`Not in the skill list: ${word}`); })();
const strings = (x) => (typeof x === 'string' ? [x] : Object.values(x ?? {}).flatMap(strings));
const plain = (s) => s.replace(MARK, '$1');
const esc = (s) => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

function date(value, style = 'short') {
  if (value === 'now') return { till: 'Till Date', now: 'Now', slash: 'Current' }[style] ?? 'Present';
  const [year, month] = value.split('-');
  if (!month) return year;
  return { short: `${MONTHS[month - 1]} ${year}`, till: `${MONTHS[month - 1]} ${year}`, now: `${MONTHS[month - 1]} ${year}`, long: `${LONG[month - 1]} ${year}`, slash: `${month}/${year}`, quote: `${MONTHS[month - 1]}'${year.slice(2)}` }[style];
}
const range = (job, p) => `${date(job.from, p.dates)} ${p.dates === 'long' ? 'to' : '–'} ${date(job.to, p.dates)}`;

/** Ordered sections with their heading and entries. Every layout draws the same content. */
function sectionsOf(p) {
  const heading = (key) => p.headings?.[key] ?? HEADINGS[key];
  const filler = (n) => Array.from({ length: n }, (_, i) => `Prepared the monthly review number ${i + 1} for the regional office and shared the notes with all branch heads on time`);
  const jobs = (p.jobs ?? []).map((j) => ({ ...j, bullets: [...j.bullets, ...filler(p.repeat ?? 0)] }));
  return [
    p.summary && { key: 'summary', heading: heading('summary'), text: p.summary },
    jobs.length && { key: 'experience', heading: heading('experience'), jobs },
    p.internships?.length && { key: 'internship', heading: heading('internship'), jobs: p.internships },
    p.projects?.length && { key: 'projects', heading: heading('projects'), projects: p.projects },
    { key: 'education', heading: heading('education'), education: p.education },
    p.certifications && { key: 'certifications', heading: heading('certifications'), lines: p.certifications },
    { key: 'skills', heading: heading('skills'), skills: p.skills },
    p.personal && { key: 'personal', heading: heading('personal'), lines: p.personal },
  ].filter(Boolean);
}
const degreeLine = (e) => `${e.degree}${e.field && !e.noField ? ` in ${e.field}` : ''}`;
const linkText = (p) => Object.entries(p.links ?? {}).map(([key, url]) => ({ url: url.startsWith('http') ? url : `https://${url}`, text: p.linkWords ? { linkedin: 'LinkedIn', github: 'GitHub', portfolio: 'Portfolio' }[key] : url }));

const bullets = (list) => `<ul>${list.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`;
const JOB = {
  right: (j, p) => `<div class="row"><b>${j.title}</b><span>${range(j, p)}</span></div><div>${j.employer}, ${j.place}</div>`,
  sidebar: (j, p) => `<div class="row"><b>${j.title}</b><span>${range(j, p)}</span></div><div>${j.employer} | ${j.place}</div>`,
  inline: (j, p) => `<div><b>${j.title}</b>, ${j.employer}, ${j.place} (${range(j, p)})</div>`,
  stacked: (j, p) => `<div><b>${j.employer}</b></div><div>${j.title}</div><div class="dim">${range(j, p)} | ${j.place}</div>`,
};
function body(section, p, style) {
  const job = JOB[style] ?? JOB.right;
  if (section.text) return `<p>${esc(section.text)}</p>`;
  if (section.jobs) {
    if (style === 'table') return `<table><tr><th>Company</th><th>Role</th><th>Period</th></tr>${section.jobs.map((j) => `<tr><td>${j.employer}</td><td>${j.title}</td><td>${range(j, p)}</td></tr>`).join('')}</table>${bullets(section.jobs.flatMap((j) => j.bullets))}`;
    return section.jobs.map((j) => `<div class="entry">${job(j, p)}${bullets(j.bullets)}</div>`).join('');
  }
  if (section.projects) return section.projects.map((x) => `<div class="entry"><b>${x.name}</b>${bullets(x.bullets)}</div>`).join('');
  if (section.education) {
    if (style === 'table') return `<table><tr><th>Degree</th><th>Institute</th><th>Year</th><th>Marks</th></tr>${section.education.map((e) => `<tr><td>${degreeLine(e)}</td><td>${e.institute}</td><td>${e.to}</td><td>${e.marks ?? '-'}</td></tr>`).join('')}</table>`;
    if (style === 'stacked') return section.education.map((e) => `<div class="entry"><div><b>${e.institute}</b></div><div>${degreeLine(e)}, ${e.to}${e.marks ? `, ${e.marks}` : ''}</div></div>`).join('');
    return section.education.map((e) => `<div class="entry"><div class="row"><b>${degreeLine(e)}</b><span>${e.to}</span></div><div>${e.institute}${e.marks ? ` | ${e.marks}` : ''}</div></div>`).join('');
  }
  if (section.skills) return Object.entries(section.skills).map(([k, list]) => `<div><b>${k}:</b> ${list.map(esc).join(', ')}</div>`).join('');
  return section.lines.map((l) => `<div>${esc(l)}</div>`).join('');
}
const block = (section, p, style) => `<section><h2>${section.heading.replace('&', '&amp;')}</h2>${body(section, p, style)}</section>`;

function contact(p, separator) {
  const parts = [p.email, p.phone[0], p.city, ...linkText(p).map((l) => `<a href="${l.url}">${l.text}</a>`)];
  return parts.join(separator);
}

const CSS = `*{box-sizing:border-box}body{margin:0;font:10.5pt/1.4 Arial,sans-serif;color:#222}h1{font-size:20pt;margin:0}h2{font-size:12pt;margin:12pt 0 4pt;border-bottom:1px solid #999}ul{margin:2pt 0 6pt;padding-left:16pt}
p{margin:2pt 0}.row{display:flex;justify-content:space-between}.entry{margin-bottom:6pt}a{color:#225}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:2pt 6pt 2pt 0;vertical-align:top}
.cols{display:flex;gap:26pt}.side{width:150pt;flex:none}.main{flex:1;min-width:0}.canva .side{background:#1f3a4d;color:#fff;padding:18pt 12pt;min-height:297mm;margin:-12mm 0 -12mm -12mm;width:180pt}.canva .side a{color:#fff}.canva .side h2{border-color:#fff}`;
const page = (title, inner, extra = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SYNTHETIC ${title}</title><style>@page{size:A4;margin:0}body{padding:12mm}${CSS}${extra}</style></head><body>${inner}</body></html>`;

function html(p, layout, id) {
  const sections = sectionsOf(p);
  const head = `<header><h1>${p.name}</h1><div>${p.title}</div><div>${contact(p, ' | ')}</div></header>`;
  if (['sidebar', 'sidebarRight', 'canva'].includes(layout)) {
    const inSide = new Set(['skills', 'certifications', 'personal']);
    const side = `<div class="side">${layout === 'canva' ? '<h2>CONTACT</h2>' : ''}<div>${contact(p, '<br>')}</div>${sections.filter((s) => inSide.has(s.key)).map((s) => block(s, p, 'sidebar')).join('')}</div>`;
    const main = `<div class="main">${layout === 'canva' ? `<h1>${p.name}</h1><div>${p.title}</div>` : ''}${sections.filter((s) => !inSide.has(s.key)).map((s) => block(s, p, 'sidebar')).join('')}</div>`;
    const top = layout === 'canva' ? '' : `<h1>${p.name}</h1><div>${p.title}</div>`;
    return page(id, `${top}<div class="cols ${layout}">${layout === 'sidebarRight' ? main + side : side + main}</div>`);
  }
  const style = ['ocr', 'scan', 'hidden', 'locked', 'damaged'].includes(layout) ? 'right' : layout;
  const hidden = { white: 'color:#fff', tiny: 'font-size:2pt' }[p.hiddenHow];
  return page(id, `${head}${sections.map((s) => block(s, p, style)).join('')}${hidden ? `<div style="${hidden}">${p.hidden}</div>` : ''}`);
}

/* DOCX */
const xml = (s) => plain(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const run = (text, bold) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const par = (runs, style) => `<w:p>${style === 'list' ? '<w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>' : style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}${runs}</w:p>`;
const table = (rows) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${par(run(c))}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
const TAB = '<w:r><w:tab/></w:r>';

export function docx(p, { headerXml } = {}) {
  const links = linkText(p);
  const linkRuns = links.map((l, i) => `<w:hyperlink r:id="rIdL${i}">${run(l.text)}</w:hyperlink>`).join(run(' | '));
  const contactLine = par(run(`${p.email} | ${p.phone[0]} | ${p.city}`));
  const bodyXml = [par(run(p.name), 'Title'), par(run(p.title)), p.contactInHeader ? '' : contactLine, links.length ? par(linkRuns) : ''];
  for (const s of sectionsOf(p)) {
    bodyXml.push(par(run(s.heading), 'Heading1'));
    if (s.text) bodyXml.push(par(run(s.text)));
    for (const j of s.jobs ?? []) bodyXml.push(par(run(j.title, true) + TAB + run(range(j, p))), par(run(`${j.employer}, ${j.place}`)), ...j.bullets.map((b) => par(run(b), 'list')));
    for (const x of s.projects ?? []) bodyXml.push(par(run(x.name, true)), ...x.bullets.map((b) => par(run(b), 'list')));
    if (s.education && p.tableEducation) bodyXml.push(table([['Degree', 'Institute', 'Year'], ...s.education.map((e) => [degreeLine(e), e.institute, e.to])]));
    else for (const e of s.education ?? []) bodyXml.push(par(run(degreeLine(e), true) + TAB + run(e.to)), par(run(`${e.institute}${e.marks ? ` | ${e.marks}` : ''}`)));
    for (const [k, list] of Object.entries(s.skills ?? {})) bodyXml.push(par(run(`${k}: `, true) + run(list.join(', '))));
    for (const l of s.lines ?? []) bodyXml.push(par(run(l), 'list'));
  }
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip({
    '[Content_Types].xml': `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    'docProps/core.xml': `${head}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:subject>SYNTHETIC</dc:subject></cp:coreProperties>`,
    'word/_rels/document.xml.rels': `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${REL}/header" Target="header1.xml"/>${links.map((l, i) => `<Relationship Id="rIdL${i}" Type="${REL}/hyperlink" Target="${l.url}" TargetMode="External"/>`).join('')}</Relationships>`,
    'word/styles.xml': `${head}<w:styles ${W}><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/></w:style></w:styles>`,
    'word/numbering.xml': `${head}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    'word/header1.xml': headerXml ?? `${head}<w:hdr ${W}>${p.contactInHeader ? contactLine : par(run(''))}</w:hdr>`,
    'word/document.xml': `${head}<w:document ${W}><w:body>${bodyXml.join('')}<w:sectPr><w:headerReference w:type="default" r:id="rId3"/></w:sectPr></w:body></w:document>`,
  });
}

/** Smallest valid ZIP: nothing compressed. */
export function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const [n, data] = [Buffer.from(name), Buffer.from(content)];
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); common.writeUInt16LE(0x21, 8); common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14); common.writeUInt32LE(data.length, 18); common.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, n, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    central.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), common, tail, n);
    offset += 30 + n.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(Object.keys(files).length, 4); end.writeUInt16LE(Object.keys(files).length, 6); end.writeUInt32LE(directory.length, 8); end.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, directory, Buffer.from('PK\x05\x06', 'latin1'), end]);
}

/** What a careful reader would write down about the file, taken from the definition and never from the parser. */
function label(p, { id, layout, tags, split }) {
  const file = `${id}.${layout === 'docx' ? 'docx' : 'pdf'}`;
  const base = { id, file, origin: 'synthetic', split, tags, asOfDate: '2026-12-22' };
  if (layout === 'locked' || layout === 'damaged') return { ...base, expected: { error: layout } };
  if (layout === 'scan') return { ...base, expected: { readable: false } };
  const sections = sectionsOf(p);
  const marked = strings([p.summary, p.jobs, p.internships, p.projects, p.certifications, p.skills]).flatMap((t) => [...t.matchAll(MARK)].map((m) => m[2] ?? m[1]));
  const entry = (j) => ({ title: j.title, employer: j.employer, start: j.from, end: j.to === 'now' ? 'present' : j.to, kind: /intern/i.test(j.title) ? 'internship' : 'job' });
  const flags = [...(['sidebar', 'sidebarRight', 'canva'].includes(layout) ? ['two_columns'] : []), ...(layout === 'ocr' ? ['ocr_layer'] : []), ...(p.hiddenHow ? [p.hiddenHow === 'tiny' ? 'tiny_text' : 'hidden_text'] : [])];
  return { ...base, expected: {
    readable: true, flags, name: p.name, email: p.email, phone: p.phone[1],
    links: Object.fromEntries(['linkedin', 'github', 'portfolio'].map((k) => [k, Boolean(p.links?.[k])])),
    sections: sections.map((s) => ({ key: s.key === p.unknownHeading ? 'other' : s.key, heading: s.heading })),
    experiences: [...(p.jobs ?? []), ...(p.internships ?? [])].map(entry), projects: p.projects?.length ?? 0,
    educations: p.education.map((e) => ({ degree: e.degree, degreeLevel: e.level })),
    skills: [...new Set([...marked, ...(p.also ?? [])].map(skillName))].sort(),
  } };
}

async function main(only) {
  const labels = [];
  const drawn = cases.map((c) => { const p = structuredClone(people[c.person]); c.change?.(p); labels.push(label(p, c)); return [p, c]; });
  writeFileSync(here('labels.json'), `${JSON.stringify(labels, null, 1)}\n`);
  console.log(`${labels.length} resumes: ${labels.filter((l) => l.split === 'holdout').length} held out`);
  if (only === '--labels') return;
  const { chromium } = createRequire(here('../../../frontend/package.json'))('@playwright/test');
  mkdirSync(here('resumes/'), { recursive: true });
  const browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1.5 });
  for (const [i, [p, c]] of drawn.entries()) {
    if (only && !c.id.includes(only)) continue;
    const out = here(`resumes/${labels[i].file}`);
    if (c.layout === 'docx') { writeFileSync(out, docx(p)); continue; }
    await tab.setContent(html(p, c.layout, c.id));
    if (c.layout === 'scan' || c.layout === 'ocr') {
      const image = (await tab.screenshot({ type: 'jpeg', quality: 60 })).toString('base64');
      const layer = c.layout === 'ocr' ? html(p, c.layout, c.id).match(/<body>(.*)<\/body>/s)[1] : '';
      await tab.setContent(page(c.id, `<img src="data:image/jpeg;base64,${image}" style="position:absolute;left:0;top:0;width:210mm;height:296.5mm"><div style="position:relative">${layer}</div>`, '.row *,header *,section *{color:transparent!important;border-color:transparent!important}li::marker{color:transparent}'));
    }
    const pdf = await tab.pdf({ preferCSSPageSize: true, printBackground: true });
    writeFileSync(out, c.layout === 'damaged' ? pdf.subarray(0, Math.floor(pdf.length * 0.4)) : pdf);
    if (c.layout === 'locked') {
      execFileSync('python', ['-c', 'import sys\nfrom pypdf import PdfReader, PdfWriter\nw=PdfWriter(clone_from=PdfReader(sys.argv[1]))\nw.add_metadata({"/Title":"SYNTHETIC"})\nw.encrypt("synthetic-password", algorithm="AES-256")\nw.write(sys.argv[1])', decodeURIComponent(out.pathname.slice(1))]);
    }
  }
  await browser.close();
}
if (process.argv[1]?.endsWith('make.js')) await main(process.argv[2]);
