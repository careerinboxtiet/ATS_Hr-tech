export const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

/**
 * What a file really is, from its bytes. The name and the browser's claim are never trusted.
 * @returns {'pdf' | 'docx' | 'locked' | 'old_doc' | 'zip' | 'other'}
 */
export function sniff(bytes) {
  if (bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) return 'pdf';
  if (bytes.subarray(0, 4).equals(Buffer.from('PK\x03\x04', 'latin1'))) return bytes.includes('word/document.xml') ? 'docx' : 'zip';
  // Word keeps a password-protected DOCX inside the old container format.
  if (bytes.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return bytes.includes(Buffer.from('EncryptedPackage', 'utf16le')) ? 'locked' : 'old_doc';
  return 'other';
}
