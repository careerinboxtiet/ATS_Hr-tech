import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';

const MAX_PAGES = 10; // [Tune] 08 §3.1
const BOLD = /bold|black|heavy|semibold|demi/i;
const ITALIC = /italic|oblique/i;
const pdfjs = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const folder = (name) => `${pathToFileURL(join(pdfjs, name)).href}/`;
const SMALL_MARK = { min: 1, max: 9 };

/** Reads text with positions, colours and links (08 §3.2). Runs only in the child process. */
export async function extractPdf(bytes) {
  let doc;
  try {
    doc = await getDocument({
      data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, fontExtraProperties: true, verbosity: 0,
      useWorkerFetch: false, standardFontDataUrl: folder('standard_fonts'), cMapUrl: folder('cmaps'), cMapPacked: true, wasmUrl: folder('wasm'),
    }).promise;
  } catch (err) {
    return { kind: 'pdf', pages: [], error: err.name === 'PasswordException' ? 'locked' : 'damaged' };
  }
  if (doc.numPages > MAX_PAGES) return { kind: 'pdf', pages: [], error: 'too_many_pages' };
  try {
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push(await readPage(await doc.getPage(n), n));
    return { kind: 'pdf', pages };
  } catch {
    return { kind: 'pdf', pages: [], error: 'damaged' };
  }
}

async function readPage(page, n) {
  const view = page.getViewport({ scale: 1 });
  const operators = await page.getOperatorList(); // also loads the fonts that commonObjs needs below
  const content = await page.getTextContent();
  const drawn = walk(operators, view);
  const fontNames = new Map();
  const items = content.items.filter((i) => i.str !== undefined && (i.str.trim() || i.width > 0)).map((item) => {
    const t = Util.transform(view.transform, item.transform);
    if (!fontNames.has(item.fontName)) fontNames.set(item.fontName, fontName(page, item.fontName));
    const name = fontNames.get(item.fontName);
    const box = { x: t[4], y: t[5], w: item.width, h: item.height, fontSize: Math.hypot(t[2], t[3]) || item.height || 1 };
    return { str: item.str, ...round(box), fontName: name, bold: BOLD.test(name), italic: ITALIC.test(name), ...drawn.look(box, item.str) };
  });
  const annotations = await page.getAnnotations();
  const links = annotations.filter((a) => a.subtype === 'Link' && (a.url || a.unsafeUrl)).map((a) => ({ url: String(a.url ?? a.unsafeUrl).slice(0, 500) }));
  page.cleanup();
  return { n, width: view.width, height: view.height, items, links, marks: drawn.marks.map(round), imageCoverage: Math.min(1, drawn.imageArea / (view.width * view.height)) };
}

const round = (box) => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v * 100) / 100]));
function fontName(page, id) {
  try { return page.commonObjs.get(id)?.name ?? ''; } catch { return ''; }
}

/**
 * Follows the drawing instructions to learn each text's colour, what lies behind it and whether it is drawn at all.
 * Text is matched by position. Whatever cannot be matched stays unknown (null), and unknown is never treated as hidden.
 */
function walk({ fnArray, argsArray }, view) {
  const runs = []; // { x, y, fill, invisible, order }
  const areas = []; // { box, fill, order }, fill null = picture, pattern or gradient
  const marks = [];
  let imageArea = 0;
  let state = { ctm: view.transform, fill: [0, 0, 0], alpha: 1, mode: 0, size: 1, charSpace: 0, wordSpace: 0, scale: 1, leading: 0, rise: 0 };
  const stack = [];
  let text = [1, 0, 0, 1, 0, 0];
  let line = text;
  const move = (x, y) => { line = Util.transform(line, [1, 0, 0, 1, x, y]); text = line; };
  const boxOf = ([x1, y1, x2, y2]) => {
    const points = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map(([x, y]) => apply(state.ctm, x, y));
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  };
  const picture = (order) => { const box = boxOf([0, 0, 1, 1]); imageArea += box.w * box.h; areas.push({ box, fill: null, order }); };
  const show = (glyphs, order) => {
    const [x, y] = apply(Util.transform(state.ctm, text), 0, state.rise);
    runs.push({ x, y, fill: state.alpha < 0.999 && state.alpha > 0.02 ? null : state.fill, invisible: state.mode === 3 || state.mode === 7 || state.alpha <= 0.02, order });
    let width = 0;
    for (const g of glyphs ?? []) {
      if (typeof g === 'number') width -= (g / 1000) * state.size;
      else if (g) width += ((g.width ?? 0) / 1000) * state.size + state.charSpace + (g.isSpace ? state.wordSpace : 0);
    }
    text = Util.transform(text, [1, 0, 0, 1, width * state.scale, 0]);
  };

  fnArray.forEach((fn, order) => {
    const args = argsArray[order] ?? [];
    switch (fn) {
      case OPS.save: stack.push({ ...state }); break;
      case OPS.restore: if (stack.length) state = stack.pop(); break;
      case OPS.transform: state.ctm = Util.transform(state.ctm, args); break;
      case OPS.paintFormXObjectBegin: stack.push({ ...state }); if (args[0]) state.ctm = Util.transform(state.ctm, args[0]); break;
      case OPS.paintFormXObjectEnd: if (stack.length) state = stack.pop(); break;
      case OPS.beginGroup: stack.push({ ...state }); break;
      case OPS.endGroup: if (stack.length) state = stack.pop(); break;
      case OPS.setFillRGBColor: state.fill = rgb(args); break;
      case OPS.setFillColorN: case OPS.setFillTransparent: state.fill = null; break;
      case OPS.setGState: for (const [key, value] of args[0] ?? []) if (key === 'ca') state.alpha = value; break;
      case OPS.beginText: text = line = [1, 0, 0, 1, 0, 0]; break;
      case OPS.setFont: state.size = args[1]; break;
      case OPS.setCharSpacing: state.charSpace = args[0]; break;
      case OPS.setWordSpacing: state.wordSpace = args[0]; break;
      case OPS.setHScale: state.scale = args[0] > 5 ? args[0] / 100 : args[0]; break;
      case OPS.setLeading: state.leading = args[0]; break;
      case OPS.setTextRise: state.rise = args[0]; break;
      case OPS.setTextRenderingMode: state.mode = args[0]; break;
      case OPS.setTextMatrix: text = line = Array.from(args[0]?.length ? args[0] : args); break;
      case OPS.moveText: move(args[0], args[1]); break;
      case OPS.setLeadingMoveText: state.leading = -args[1]; move(args[0], args[1]); break;
      case OPS.nextLine: move(0, -Math.abs(state.leading)); break;
      case OPS.showText: show(args[0], order); break;
      case OPS.constructPath: {
        const [paint, , bounds] = args;
        const fills = [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(paint);
        if (!fills || !bounds || state.alpha <= 0.02) break;
        const box = boxOf(bounds);
        areas.push({ box, fill: state.alpha < 0.999 ? null : state.fill, order });
        if (Math.min(box.w, box.h) >= SMALL_MARK.min && Math.max(box.w, box.h) <= SMALL_MARK.max && Math.abs(box.w - box.h) < 2) marks.push(box);
        break;
      }
      case OPS.shadingFill: areas.push({ box: { x: 0, y: 0, w: view.width, h: view.height }, fill: null, order }); break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: picture(order); break;
    }
  });

  const contains = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  const look = (box, str) => {
    const near = str.trim() ? runs.filter((r) => Math.abs(r.y - box.y) < Math.max(1, 0.3 * box.fontSize) && r.x >= box.x - 1 && r.x <= box.x + Math.max(box.w, 1)) : [];
    if (!near.length) return { fill: null, bg: null, invisible: false };
    const same = near.every((r) => String(r.fill) === String(near[0].fill));
    const area = areas.findLast((a) => a.order < near[0].order && contains(a.box, box.x + box.w / 2, box.y - box.fontSize * 0.3));
    return { fill: same ? near[0].fill : null, bg: area ? area.fill : [255, 255, 255], invisible: near.every((r) => r.invisible) };
  };
  return { look, marks, imageArea };
}

const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const rgb = (args) => (typeof args[0] === 'string' ? [1, 3, 5].map((i) => parseInt(args[0].slice(i, i + 2), 16)) : Array.from(args).slice(0, 3));
