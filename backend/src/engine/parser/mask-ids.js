const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];

/** The checksum every Aadhaar number carries (Verhoeff). */
export const isAadhaar = (digits) =>
  /^[2-9]\d{11}$/.test(digits) && [...digits].reverse().reduce((c, digit, i) => D[c][P[i % 8][Number(digit)]], 0) === 0;

const hide = (text) => text.replace(/[A-Za-z0-9]/g, '*');
const ID_LABEL = /(aadhaa?r|\buid(ai)?)\b[^\n\d]{0,20}$/i; // a mistyped number next to this word is still an ID
const PHONE_LABEL = /(phone|mobile|mob|tel|cell|contact|whatsapp|call|ph)\W*$/i;

/** Hides Aadhaar and PAN numbers before anything is saved. The length never changes, so offsets stay right. */
export const maskIds = (text) => text
  .replace(/(?<![\d+])[2-9]\d{3}([ -]?)\d{4}\1\d{4}(?!\d)/g, (match, _, at) => {
    const isPhone = /^91[6-9]\d{9}$/.test(match) && PHONE_LABEL.test(text.slice(Math.max(0, at - 20), at));
    const isId = isAadhaar(match.replace(/\D/g, '')) || ID_LABEL.test(text.slice(Math.max(0, at - 40), at));
    return isId && !isPhone ? hide(match) : match;
  })
  .replace(/\b[A-Z]{3}[PCHFATBLJG][A-Z]\d{4}[A-Z]\b/g, hide);
