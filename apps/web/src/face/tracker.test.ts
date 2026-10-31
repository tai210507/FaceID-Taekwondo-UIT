import { expect, test } from "vite-plus/test";

import { initialTracker, releaseRequest, trackFrame, type TrackerState } from "./tracker";

const run = (
  frames: string[][],
  framesRequired = 4,
  date = "2026-10-30",
  start = initialTracker(date),
) => {
  let state: TrackerState = start;
  const marks: string[] = [];
  for (const seen of frames) {
    const step = trackFrame(state, date, new Set(seen), framesRequired);
    state = step.state;
    marks.push(...step.toMark);
  }
  return { state, marks };
};

test("marks a member after the required consecutive frames, once", () => {
  expect(run([["A"], ["A"], ["A"], ["A"], ["A"], ["A"]]).marks).toEqual(["A"]);
});

test("a missed frame resets the streak", () => {
  expect(run([["A"], ["A"], ["A"], [], ["A"], ["A"], ["A"]]).marks).toEqual([]);
});

test("tracks several members independently", () => {
  expect(run([["A", "B"], ["A", "B"], ["A"], ["A", "B"]], 3).marks).toEqual(["A"]);
});

test("a new club day forgets yesterday's marks", () => {
  const { state } = run([["A"], ["A"]], 2, "2026-10-30");
  expect(run([["A"], ["A"]], 2, "2026-10-31", state).marks).toEqual(["A"]);
});

test("a released request can be marked again", () => {
  const { state } = run([["A"], ["A"]], 2);
  expect(run([["A"], ["A"]], 2, "2026-10-30", releaseRequest(state, "A")).marks).toEqual(["A"]);
});
