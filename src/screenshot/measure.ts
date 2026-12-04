// One measurement of an iteration, read in the browser the studio already opens for its
// screenshots (ROUGHBOOK-HARNESS-PLAN.md, H7): how far the page scrolls sideways, and the text that
// is hard to read against what is painted behind it. Nothing of it leaves the machine: get_checks,
// finish_run and roughbook screenshot show it to the agent and the designer. The words are the
// backend's measured checks' (its utils/rules/measuredChecks.ts), so the agent reads the same
// sentence the web's judge writes.
import type { Finding } from '../runs/types.js';

/** What the page measured at one viewport, once it settled. */
export type PageMeasures = {
  /** How far the document is wider than the viewport, in CSS px; 0 when it is not. */
  overflowX: number;
  /** Text below the contrast it needs, lowest first, at most MAX_CONTRAST of them. */
  contrast: { text: string; ratio: number; fontSize: number }[];
  /** How many pieces of text were below it, of which `contrast` lists the lowest. */
  lowContrast: number;
};

/** The widest viewport the sideways-scroll floor applies at (the backend's phone-390). */
export const PHONE_WIDTH = 390;
/** Sideways scroll tolerated, in px: one px is subpixel rounding, not a page that scrolls. */
const OVERFLOW_TOLERANCE_PX = 1;
/** WCAG AA contrast for body text, and for large text (over 24 px), as the backend reads it. */
const CONTRAST_MIN = 4.5;
const CONTRAST_MIN_LARGE = 3;
const LARGE_TEXT_PX = 24;
/** The most low-contrast pieces of text kept, and the most elements read. */
const MAX_CONTRAST = 20;
const MAX_ELEMENTS = 600;
/** How many screens down the page the contrast is read, scrolling a screen at a time. */
const MAX_SCREENS = 12;

export const MEASURED_OVERFLOW = 'MEASURED_OVERFLOW_390';
export const MEASURED_CONTRAST = 'MEASURED_CONTRAST_BEHIND';

/**
 * Runs in the page after its screenshot, so scrolling it changes no picture. The sideways scroll
 * is the document's scrollWidth against the viewport's width, as the backend's render measures it.
 * The contrast is read from computed colours: for each element with text of its own, its text
 * colour over the colours painted behind it at its middle (elementsFromPoint), from the top layer
 * down to the first opaque one. Text over a picture, a gradient, a video or a canvas, text filled
 * by its background, and text that is not shown are skipped: their contrast is not in the styles.
 * Every colour is drawn on a 1 px canvas, so any CSS colour syntax reads as sRGB.
 */
export function measureScript(width: number): string {
  return `(function () {
  var width = ${JSON.stringify(width)};
  var root = document.documentElement;
  var overflowX = Math.max(0, root.scrollWidth - width);
  var canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  var ctx = canvas.getContext('2d', { willReadFrequently: true });
  var colours = {};
  function rgba(value) {
    if (colours[value]) return colours[value];
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0)';
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    var d = ctx.getImageData(0, 0, 1, 1).data;
    var read = [d[0], d[1], d[2], d[3] / 255];
    colours[value] = read;
    return read;
  }
  function over(top, under) {
    var a = top[3];
    return [0, 1, 2].map(function (i) { return top[i] * a + under[i] * (1 - a); });
  }
  function channel(v) {
    v = v / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  function luminance(c) {
    return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  }
  function ratio(a, b) {
    var x = luminance(a);
    var y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function shown(element) {
    var opacity = 1;
    for (var node = element; node && node.nodeType === 1; node = node.parentElement) {
      var style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      opacity *= parseFloat(style.opacity) || 0;
    }
    return opacity >= 0.1;
  }
  function painted(element) {
    var tag = element.tagName.toLowerCase();
    if (['img', 'video', 'canvas', 'svg', 'picture', 'iframe', 'object', 'embed'].indexOf(tag) !== -1) return true;
    var style = getComputedStyle(element);
    return style.backgroundImage !== 'none' || style.backdropFilter && style.backdropFilter !== 'none';
  }
  function behind(element, x, y) {
    var stack = document.elementsFromPoint(x, y);
    var start = stack.indexOf(element);
    if (start === -1) return null;
    var layers = [];
    for (var i = start; i < stack.length; i += 1) {
      var item = stack[i];
      if (painted(item)) return null;
      var colour = rgba(getComputedStyle(item).backgroundColor);
      if (colour[3] > 0) layers.push(colour);
      if (colour[3] >= 1) break;
    }
    var under = [255, 255, 255];
    for (var j = layers.length - 1; j >= 0; j -= 1) under = over(layers[j], under);
    return under;
  }
  // Decorations often take no pointer events, and elementsFromPoint would see through them.
  var hit = document.createElement('style');
  hit.textContent = '* { pointer-events: auto !important; }';
  (document.head || root).appendChild(hit);
  var low = [];
  var seen = new Set();
  var read = 0;
  var height = innerHeight;
  var screens = Math.min(${MAX_SCREENS}, Math.max(1, Math.ceil(root.scrollHeight / height)));
  for (var screen = 0; screen < screens && read < ${MAX_ELEMENTS}; screen += 1) {
    scrollTo(0, screen * height);
    var walker = document.createTreeWalker(document.body || root, NodeFilter.SHOW_TEXT);
    for (var node = walker.nextNode(); node && read < ${MAX_ELEMENTS}; node = walker.nextNode()) {
      var element = node.parentElement;
      if (!element || seen.has(element) || !node.textContent.trim()) continue;
      if (element.closest('svg, script, style, noscript, template')) continue;
      var box = element.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) continue;
      var x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1);
      var y = box.top + Math.min(box.height, 40) / 2;
      if (y < 0 || y >= height) continue;
      seen.add(element);
      read += 1;
      if (!shown(element)) continue;
      var style = getComputedStyle(element);
      var clip = style.backgroundClip || style.webkitBackgroundClip;
      if (clip === 'text' || style.webkitBackgroundClip === 'text') continue;
      var fill = style.webkitTextFillColor;
      var ink = rgba(fill && fill !== style.color ? fill : style.color);
      if (ink[3] === 0) continue;
      var under = behind(element, x, y);
      if (!under) continue;
      var size = parseFloat(style.fontSize) || 16;
      var needed = size > ${LARGE_TEXT_PX} ? ${CONTRAST_MIN_LARGE} : ${CONTRAST_MIN};
      var r = Math.round(ratio(over(ink, under), under) * 100) / 100;
      if (r < needed) {
        low.push({ text: element.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60), ratio: r, fontSize: size });
      }
    }
  }
  hit.remove();
  scrollTo(0, 0);
  low.sort(function (a, b) { return a.ratio - b.ratio; });
  return JSON.stringify({ overflowX: overflowX, contrast: low.slice(0, ${MAX_CONTRAST}), lowContrast: low.length });
})()`;
}

const finite = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null;

/** What the page answered, read as untrusted: null when it is not the measure's shape. */
export function readMeasures(text: unknown): PageMeasures | null {
  if (typeof text !== 'string') return null;
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return null;
  }
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const overflowX = finite(raw.overflowX, 0, 1_000_000);
  if (overflowX === null) return null;
  const contrast: PageMeasures['contrast'] = [];
  for (const item of Array.isArray(raw.contrast) ? raw.contrast.slice(0, MAX_CONTRAST) : []) {
    const { text: words, ratio, fontSize } = (item ?? {}) as Record<string, unknown>;
    const r = finite(ratio, 1, 21);
    if (typeof words !== 'string' || r === null) continue;
    contrast.push({
      text: words.slice(0, 60),
      ratio: r,
      fontSize: finite(fontSize, 0, 1000) ?? 16
    });
  }
  const lowContrast = Math.max(contrast.length, finite(raw.lowContrast, 0, 100_000) ?? 0);
  return { overflowX, contrast, lowContrast };
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

const quote = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 40 ? `${clean.slice(0, 39)}…` : clean;
};

const needed = (item: { fontSize: number }) =>
  item.fontSize > LARGE_TEXT_PX ? CONTRAST_MIN_LARGE : CONTRAST_MIN;

/**
 * The findings for one viewport's measures, in the backend's measured checks' words: the sideways
 * scroll at 390 px or narrower, and the text below its contrast. `contrast` false leaves the
 * contrast out, so a page measured at several widths names it once.
 */
export function measuredFindings(
  measures: PageMeasures,
  width: number,
  contrast = true
): Finding[] {
  const found: Finding[] = [];
  const at = `at ${width} px`;
  if (width <= PHONE_WIDTH && measures.overflowX > OVERFLOW_TOLERANCE_PX) {
    found.push({
      code: MEASURED_OVERFLOW,
      message: `The page scrolls sideways ${at}: it is ${Math.round(measures.overflowX)} px wider than the screen.`
    });
  }
  const worst = measures.contrast[0];
  if (contrast && worst) {
    const others = Math.max(measures.lowContrast, measures.contrast.length) - 1;
    const more = others > 0 ? ` and ${plural(others, 'other')}` : '';
    found.push({
      code: MEASURED_CONTRAST,
      message: `Text is hard to read against what is behind it ${at}: "${quote(worst.text)}"${more} at ${worst.ratio.toFixed(1)}:1, below ${needed(worst)}:1.`
    });
  }
  return found;
}
