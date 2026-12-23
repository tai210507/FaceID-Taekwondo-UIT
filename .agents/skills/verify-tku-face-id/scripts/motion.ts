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

/** Clicks `toggle` and measures every visible part of the shell at each 5 ms of the transition. */
export function measureToggle(page: Page, toggle: string): Promise<Motion> {
  return page.evaluate(async (toggle) => {
    type Seen = { x: number; y: number; right: number; shown: number; part: string };
    const STEP = 5;
    const sidebar = document.querySelector<HTMLElement>("[data-slot=sidebar-container]")!;
    const edge = () => sidebar.getBoundingClientRect().right;
    const inShell = (el: Element) =>
      sidebar.contains(el) || (!!el.closest("header") && !el.closest("main"));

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

    // A transparent box has no edge to watch.
    const paints = (el: Element) => {
      const style = getComputedStyle(el);
      return style.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(style.borderTopWidth) > 0;
    };

    const look = () => {
      const seen = new Map<Node, Seen>();
      const add = (node: Node, el: Element, box: DOMRect, part: string) => {
        if (!box.width || !box.height || el.closest(".sr-only")) return;
        const shown = shownShare(el, box);
        seen.set(node, { x: box.left, y: box.top, right: box.right, shown, part });
      };
      for (const el of document.querySelectorAll("body *")) {
        if (!inShell(el) || el.parentElement!.closest("[data-stage-art]")) continue;
        if (el.matches("[data-stage-art]")) {
          add(el, el, el.getBoundingClientRect(), "box backdrop");
          continue;
        }
        const icon = el.matches("svg, img");
        const box = el.matches("a, button, section, p, div, header") && paints(el);
        const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 28);
        if (icon) add(el, el, el.getBoundingClientRect(), `icon ${el.classList[1] ?? el.tagName}`);
        if (box) add(el, el, el.getBoundingClientRect(), `box "${name}"`);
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

    const before = look();
    const startEdge = edge();
    document.querySelector<HTMLElement>(toggle)!.click();
    await Promise.resolve();
    const running = new Set<Animation>();
    const hold = (time: number) => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getTiming().iterations === Infinity) continue;
        animation.pause();
        running.add(animation);
      }
      for (const animation of running) animation.currentTime = time;
    };
    hold(0);
    await new Promise(requestAnimationFrame);
    hold(0);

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
        if (Math.abs(step) < 0.5) continue;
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
  }, toggle);
}
