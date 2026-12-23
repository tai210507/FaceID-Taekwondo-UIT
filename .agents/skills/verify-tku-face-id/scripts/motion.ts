// Proves the sidebar's motion. The clock is stepped, not sampled live, so machine load cannot change the result.
import type { Page } from "playwright";

/** One moving part's worst error over the whole transition, in px. */
export type Track = {
  part: string;
  from: [number, number];
  to: [number, number];
  /** Movement on the first frame, before any time has passed. */
  jump: number;
  /** Furthest distance from the straight line between its ends. */
  bend: number;
  /** Furthest distance from where the sidebar's own progress says it should be. */
  drift: number;
};

export type Motion = {
  tracks: Track[];
  /** Parts whose visibility changes in one step instead of fading or being uncovered. */
  pops: string[];
};

const TOGGLE = '[aria-label="Thu gọn thanh bên"], [aria-label="Mở rộng thanh bên"]';

/** Clicks twice at one spot without moving the cursor. Returns whether the sidebar was open before, between and after. */
export async function toggleTwiceInPlace(page: Page) {
  const isOpen = () =>
    page.locator('[data-slot=sidebar][data-state="expanded"]').count().then(Boolean);
  const box = (await page.locator(TOGGLE).filter({ visible: true }).boundingBox())!;
  const states = [await isOpen()];

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let click = 0; click < 2; click++) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(400);
    states.push(await isOpen());
  }
  return states;
}

/** Clicks the sidebar's toggle and measures every visible part of the shell and the page at each 5 ms of the transition. `interrupted` starts from halfway through the opposite toggle. */
export function measureToggle(page: Page, interrupted = false): Promise<Motion> {
  const args = { toggle: TOGGLE, interrupted };
  return page.evaluate(async ({ toggle, interrupted }) => {
    type Seen = { x: number; y: number; right: number; shown: number; part: string };
    const STEP = 5;
    const sidebar = document.querySelector<HTMLElement>("[data-slot=sidebar-container]")!;
    const edge = () => sidebar.getBoundingClientRect().right;
    const isMeasured = (el: Element) => sidebar.contains(el) || !!el.closest("header, main");

    // Opacity times the share of the box that no ancestor clips.
    const shownShare = (el: Element, box: DOMRect) => {
      let [left, top, right, bottom] = [box.left, box.top, box.right, box.bottom];
      let opacity = 1;
      for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.visibility === "hidden") return 0;
        opacity *= Number(style.opacity);
        if (at === el || style.overflowX === "visible") continue;
        const clip = at.getBoundingClientRect();
        left = Math.max(left, clip.left);
        top = Math.max(top, clip.top);
        right = Math.min(right, clip.right);
        bottom = Math.min(bottom, clip.bottom);
      }
      const area = Math.max(0, right - left) * Math.max(0, bottom - top);
      return (opacity * area) / (box.width * box.height);
    };

    // A transparent box has no edge to watch. A `data-frame` box draws on `::before`, which moves on its own.
    const paints = (el: Element) => {
      const style = getComputedStyle(el, el.matches("[data-frame]") ? "::before" : undefined);
      const clear = (color: string) => color === "rgba(0, 0, 0, 0)";
      const line = (side: "Top" | "Right" | "Bottom") =>
        parseFloat(style[`border${side}Width`]) > 0 && !clear(style[`border${side}Color`]);
      return !clear(style.backgroundColor) || line("Top") || line("Right") || line("Bottom");
    };
    const paintedBox = (el: Element) => {
      const box = el.getBoundingClientRect();
      if (!el.matches("[data-frame]")) return box;
      const { transform } = getComputedStyle(el, "::before");
      const { a, d, e, f } = new DOMMatrix(transform === "none" ? "" : transform);
      const [width, height] = [box.width * a, box.height * d];
      const left = box.left + (box.width - width) / 2 + e;
      return new DOMRect(left, box.top + (box.height - height) / 2 + f, width, height);
    };

    const look = () => {
      const seen = new Map<Node, Seen>();
      const add = (node: Node, el: Element, box: DOMRect, part: string) => {
        if (!box.width || !box.height || el.closest(".sr-only")) return;
        if (box.top > innerHeight || box.bottom < 0) return;
        const shown = shownShare(el, box);
        seen.set(node, { x: box.left, y: box.top, right: box.right, shown, part });
      };
      for (const el of document.querySelectorAll("body *")) {
        if (!isMeasured(el) || el.parentElement!.closest("[data-stage-art]")) continue;
        if (el.matches("[data-stage-art]")) {
          add(el, el, el.getBoundingClientRect(), "box backdrop");
          continue;
        }
        const icon = el.matches("svg, img");
        const box = el instanceof HTMLElement && !icon && paints(el);
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 28);
        if (icon) add(el, el, el.getBoundingClientRect(), `icon ${el.classList[1] ?? el.tagName}`);
        if (box) add(el, el, paintedBox(el), `box ${el.localName} "${name}"`);
        if (el.closest("svg")) continue;
        for (const node of el.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          add(node, el, range.getBoundingClientRect(), `text "${node.textContent.slice(0, 28)}"`);
        }
      }
      return seen;
    };

    const running = new Set<Animation>();
    const hold = (time: number) => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getTiming().iterations === Infinity) continue;
        animation.pause();
        running.add(animation);
      }
      for (const animation of running) animation.currentTime = time;
    };
    const start = async () => {
      document.querySelector<HTMLElement>(toggle)!.click();
      await Promise.resolve();
      hold(0);
      await new Promise(requestAnimationFrame);
      hold(0);
    };
    if (interrupted) {
      await start();
      hold(100);
      running.clear();
    }

    const before = look();
    const startEdge = edge();
    await start();

    const ends = [...running].map((a) => Number(a.effect!.getComputedTiming().endTime));
    const length = Math.max(0, ...ends);
    const frames: { edge: number; seen: Map<Node, Seen> }[] = [];
    for (let time = 0; time <= length; time += STEP) {
      hold(time);
      frames.push({ edge: edge(), seen: look() });
    }
    for (const animation of running) animation.finish();
    await new Promise((done) => setTimeout(done, 300));
    const after = look();
    const endEdge = edge();

    const tracks: Track[] = [];
    for (const [node, a] of before) {
      const b = after.get(node);
      if (!b) continue;
      // A part hidden at either end fades, so only `pops` judges it.
      if (a.shown < 0.05 || b.shown < 0.05) continue;
      const measure = (key: "x" | "right", part: string) => {
        const [dx, dy] = [b[key] - a[key], b.y - a.y];
        const span = Math.hypot(dx, dy);
        const track = { part, jump: 0, bend: 0, drift: 0 };
        frames.forEach((frame, i) => {
          const p = frame.seen.get(node);
          if (!p) return;
          const [px, py] = [p[key] - a[key], p.y - a.y];
          const s = (frame.edge - startEdge) / (endEdge - startEdge);
          if (i === 0) track.jump = Math.hypot(px, py);
          const off = span < 0.5 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / span;
          track.bend = Math.max(track.bend, off);
          track.drift = Math.max(track.drift, Math.hypot(px - s * dx, py - s * dy));
        });
        tracks.push({ ...track, from: [a[key], a.y], to: [b[key], b.y] });
      };
      measure("x", a.part);
      if (a.part.startsWith("box")) measure("right", `${a.part} right edge`);
    }

    const looks = [before, ...frames.map((frame) => frame.seen), after];
    const pops = new Set<string>();
    for (let i = 1; i < looks.length; i++) {
      const [prev, next] = [looks[i - 1], looks[i]];
      for (const node of new Set([...prev.keys(), ...next.keys()])) {
        const [p, n] = [prev.get(node), next.get(node)];
        const step = (n?.shown ?? 0) - (p?.shown ?? 0);
        // The sidebar's edge may wipe a part no wider than one step's travel in that one step.
        const { x, right } = (p ?? n)!;
        const wipe = (Math.abs(endEdge - startEdge) * STEP) / length / (right - x);
        if (Math.abs(step) < Math.max(0.5, wipe * 1.2)) continue;
        // An icon that another replaces on the same spot, such as the toggle's, reads as one icon.
        const [from, others] = p ? [p, next] : [n!, prev];
        const replaced = [...others].some(
          ([other, o]) =>
            other !== node &&
            other.nodeName === "svg" &&
            node.nodeName === "svg" &&
            Math.hypot(o.x - from.x, o.y - from.y) < 1
        );
        if (replaced) continue;
        pops.add(`${(p ?? n)!.part} ${step < 0 ? "vanishes" : "appears"} at ${(i - 1) * STEP} ms`);
      }
    }
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      pops: [...pops],
      tracks: tracks.map((t) => ({
        part: t.part,
        from: [round(t.from[0]), round(t.from[1])],
        to: [round(t.to[0]), round(t.to[1])],
        jump: round(t.jump),
        bend: round(t.bend),
        drift: round(t.drift),
      })),
    };
  }, args);
}
