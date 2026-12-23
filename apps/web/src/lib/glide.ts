import { flushSync } from "react-dom";

const DURATION = 200;
// Rows this far outside the window can still slide into it.
const MARGIN = 200;

type Shift = { x: number; y: number };
/** Where a part is drawn. `x` and `y` follow its text when it has any, since centered text moves apart from its box. */
type Look = Shift & { box: DOMRect };
type Slide = { el: Element; from: string; pseudoElement?: "::before" };

const range = document.createRange();
let slides: Animation[] = [];
let widened: HTMLElement[] = [];

/**
 * Applies `update`, then slides each part of every `[data-glide]` tree from its old place to its new one.
 * The page lays out once. The slides are linear transforms, so parts that move together stay together.
 */
export function glide(update: () => void) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    flushSync(update);
    return;
  }

  // An interrupted slide continues from what is on screen, so this looks before it stops the last one.
  const before = new Map<Element, Look>();
  const roots = [...document.querySelectorAll("[data-glide]")];
  for (const root of roots) record(root, before);
  stop();

  flushSync(update);

  const planned: Slide[] = [];
  const scrollers: [HTMLElement, number][] = [];
  for (const root of roots) plan(root, { x: 0, y: 0 }, { before, planned, scrollers });

  for (const [el, extra] of scrollers) widen(el, extra);
  // Starting a slide restyles its element if that element or a parent just got one. Frames first, then children
  // before parents, keeps that to one pass.
  const order = planned
    .toReversed()
    .toSorted((a, b) => Number(!!b.pseudoElement) - Number(!!a.pseudoElement));
  slides = order.map(({ el, from, pseudoElement }) =>
    el.animate([{ transform: from }, { transform: "none" }], { duration: DURATION, pseudoElement })
  );
  if (slides[0]) slides[0].onfinish = stop;
}

function stop() {
  for (const slide of slides) slide.cancel();
  for (const el of widened) el.style.marginRight = el.style.paddingRight = "";
  slides = [];
  widened = [];
}

function record(el: Element, looks: Map<Element, Look>) {
  const look = lookAt(el);
  if (!look) return;

  if (slides.length && el.hasAttribute("data-frame")) look.box = frameBox(el, look.box);
  looks.set(el, look);
  if (el instanceof SVGElement) return;
  for (const child of el.children) record(child, looks);
}

/** Undefined for a part that is far outside the window. */
function lookAt(el: Element): Look | undefined {
  const box = el.getBoundingClientRect();
  const empty = !box.width || !box.height;
  const far = box.bottom < -MARGIN || box.top > innerHeight + MARGIN;
  if (far && !empty) return undefined;
  if (el.firstChild?.nodeType !== Node.TEXT_NODE) return { box, x: box.left, y: box.top };

  range.selectNodeContents(el);
  const text = range.getBoundingClientRect();
  return { box, x: text.left, y: text.top };
}

/** The box `::before` draws right now, which differs from its element's while it slides. */
function frameBox(el: Element, box: DOMRect) {
  const { transform } = getComputedStyle(el, "::before");
  if (transform === "none") return box;

  const { a, d, e, f } = new DOMMatrix(transform);
  const [width, height] = [box.width * a, box.height * d];
  return new DOMRect(
    box.left + (box.width - width) / 2 + e,
    box.top + (box.height - height) / 2 + f,
    width,
    height
  );
}

type Plan = { before: Map<Element, Look>; planned: Slide[]; scrollers: [HTMLElement, number][] };

/** Plans the slides of `el` and its children, each relative to `parent`, how far the parent starts from its new place. */
function plan(el: Element, parent: Shift, out: Plan) {
  const now = lookAt(el);
  if (!now) return;

  const old = out.before.get(el);
  const known = old && old.box.width > 0 && now.box.width > 0;
  let shift = known ? { x: old.x - now.x, y: old.y - now.y } : parent;
  // Transforms do nothing on inline elements, so those ride with their parent.
  if (!same(shift, parent) && getComputedStyle(el).display === "inline") shift = parent;

  const resized =
    known &&
    (Math.abs(old.box.width - now.box.width) > 0.5 ||
      Math.abs(old.box.height - now.box.height) > 0.5);

  if (resized && el.hasAttribute("data-frame")) {
    out.planned.push({ el, from: stretch(old.box, now.box, shift), pseudoElement: "::before" });
  }
  if (resized && isPlainBox(el)) {
    out.planned.push({ el, from: stretch(old.box, now.box, parent, isMirrored(el)) });
    return;
  }

  if (!same(shift, parent)) {
    const [x, y] = [shift.x - parent.x, shift.y - parent.y];
    out.planned.push({ el, from: `translate(${x}px, ${y}px)` });
  }
  if (resized && el instanceof HTMLElement && getComputedStyle(el).overflowX === "auto") {
    out.scrollers.push([el, old.box.width - now.box.width]);
  }
  if (el instanceof SVGElement) return;
  for (const child of el.children) plan(child, shift, out);
}

const same = (a: Shift, b: Shift) => Math.abs(a.x - b.x) <= 0.5 && Math.abs(a.y - b.y) <= 0.5;

/** A box with nothing inside, which can stretch without distorting text. */
const isPlainBox = (el: Element) => !el.firstChild && !el.matches("svg, input, textarea");

// The `scale` property applies outside `transform`, so it also mirrors the slide.
const isMirrored = (el: Element) => getComputedStyle(el).scale.startsWith("-1");

/** The transform that draws `now` over `old`, inside a parent that starts `parent` away. */
function stretch(old: DOMRect, now: DOMRect, parent: Shift, mirrored = false) {
  const x = old.left + old.width / 2 - (now.left + now.width / 2) - parent.x;
  const y = old.top + old.height / 2 - (now.top + now.height / 2) - parent.y;
  const scale = `scale(${old.width / now.width}, ${old.height / now.height})`;
  return `translate(${mirrored ? -x : x}px, ${y}px) ${scale}`;
}

/** Moves a shrinking scroller's clip out of the way, so its right-hand content stays visible as it slides in. */
function widen(el: HTMLElement, extra: number) {
  if (extra <= 0) return;

  const padding = parseFloat(getComputedStyle(el).paddingRight);
  el.style.marginRight = `${-extra}px`;
  el.style.paddingRight = `${padding + extra}px`;
  widened.push(el);
}
