import { crc32, inflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { docx } from '../golden/make.js';
import { people } from '../golden/people.js';

const golden = (file) => readFileSync(new URL(`../golden/resumes/${file}`, import.meta.url));

/** A PDF written by hand, so odd contents are easy to add. A page is one line or a list of lines. */
export function pdf(pages, extra = '') {
  const objects = [`<< /Type /Catalog /Pages 2 0 R ${extra} >>`, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const page of pages) {
    const body = `BT /F1 12 Tf 50 780 Td ${[page].flat().map((line) => `(${line}) Tj 0 -16 Td`).join(' ')} ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  }
  let out = '%PDF-1.7\n';
  const at = objects.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return start; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Isha', 'Rohan', 'Nisha', 'Vikram', 'Tara', 'Manoj', 'Leela'];
const LAST = ['Sharma', 'Iyer', 'Khan', 'Das', 'Patil', 'Reddy', 'Joshi', 'Bose', 'Nair', 'Gill'];
const jobs = Object.values(people);
/** One of any number of different made-up people. */
export function person(n, fields = {}) {
  const [name, tag] = [`${FIRST[n % 10]} ${LAST[Math.floor(n / 10) % 10]}`, fields.tag ?? 'x'];
  return { ...jobs[n % jobs.length], name, email: `${name.toLowerCase().replace(' ', '.')}.${tag}${n}@example.com`, phone: [`+91 98${String(10_000_000 + n)}`], links: {}, contactInHeader: false, ...fields };
}
const linesOf = (p) => [p.name, `${p.email} | ${p.phone[0]} | Pune`, '', 'EXPERIENCE', `Backend Developer, Sahyadri Payments    Jan ${2015 + (p.name.length % 8)} - Present`, 'Built REST APIs in Node.js and PostgreSQL',
  'Moved nightly jobs to Docker containers', '', 'EDUCATION', 'B.Tech Computer Science, Deccan Institute, 2014', '', 'SKILLS', 'Node.js, PostgreSQL, Git, JavaScript'];
export const good = (n, fields) => (n % 3 ? { name: `resume-${n}.docx`, bytes: docx(person(n, fields)) } : { name: `resume-${n}.pdf`, bytes: pdf([linesOf(person(n, fields))]) });

/** The same file with something after its end: it opens the same way and has another hash. */
const again = (file, n) => Buffer.concat([golden(file), Buffer.from(`\n%${n}`)]);
const SCANS = ['63-rahul-scan.pdf', '64-meena-scan.pdf', '65-zoya-scan.pdf'];
const LOCKED = ['66-rahul-locked.pdf', '67-farah-locked.pdf', '68-pooja-locked.pdf'];

/**
 * Files like the ones a company really has (12 §8.3).
 * @param {{ good, sameEmail, sameFile, scanned, noEmail, fake, locked, damaged }} counts how many of each
 */
export function corpus(counts, tag) {
  const many = (n, make) => Array.from({ length: n ?? 0 }, (_, i) => make(i));
  const files = [
    ...many(counts.good, (i) => good(i, { tag })),
    // The same person again, in the other format.
    ...many(counts.sameEmail, (i) => ({ name: `again-${i}.docx`, bytes: docx({ ...person(i * 3, { tag }), summary: 'An older version of this resume.' }) })),
    ...many(counts.sameFile, (i) => ({ name: `copy-${i}.docx`, bytes: good(i * 3 + 1, { tag }).bytes })),
    ...many(counts.scanned, (i) => ({ name: `scan-${i}.pdf`, bytes: again(SCANS[i % 3], `${tag}${i}`) })),
    ...many(counts.noEmail, (i) => ({ name: `no-email-${i}.docx`, bytes: docx(person(i, { email: '' })) })),
    ...many(counts.fake, (i) => ({ name: `fake-${i}.pdf`, bytes: Buffer.from(`MZ\x90\x00 program ${i}`, 'latin1') })),
    ...many(counts.locked, (i) => ({ name: `locked-${i}.pdf`, bytes: golden(LOCKED[i % 3]) })),
    ...many(counts.damaged, (i) => ({ name: `damaged-${i}.pdf`, bytes: golden(['69-meena-damaged.pdf', '70-imran-damaged.pdf', '71-ananya-damaged.pdf'][i % 3]) })),
  ];
  return Object.fromEntries(files.map((f) => [`resumes/${f.name}`, f.bytes]));
}
export const CORPUS_500 = { good: 420, sameEmail: 20, sameFile: 10, scanned: 15, noEmail: 15, fake: 10, locked: 5, damaged: 5 };

/** Reads a ZIP that we made ourselves: name → text. */
export function readZip(bytes) {
  const files = {};
  for (let at = 0; bytes.readUInt32LE(at) === 0x04034b50;) {
    const [crc, packed, nameLength] = [bytes.readUInt32LE(at + 14), bytes.readUInt32LE(at + 18), bytes.readUInt16LE(at + 26)];
    const start = at + 30 + nameLength;
    const data = inflateRawSync(bytes.subarray(start, start + packed));
    if (crc32(data) !== crc) throw new Error('This ZIP is damaged.');
    files[bytes.toString('utf8', at + 30, start)] = data.toString();
    at = start + packed;
  }
  return files;
}
