import { describe, expect, test } from "vite-plus/test";

import { arrivalBuckets } from "../arrivals";

const at = (hh: number, mm: number, name = `${hh}:${mm}`): { markedAt: number; name: string } => ({
  markedAt: Date.UTC(2026, 9, 31, hh - 7, mm),
  name,
});

describe("arrivalBuckets", () => {
  test("no arrivals draws no chart", () => {
    expect(arrivalBuckets([])).toBeNull();
  });

  test("a short session uses 5-minute buckets on round local times and keeps every arrival", () => {
    const result = arrivalBuckets([at(8, 43, "A"), at(8, 44, "B"), at(9, 15, "C")])!;
    expect(result.minutes).toBe(5);
    expect(new Date(result.buckets[0]!.start).getUTCMinutes()).toBe(40);
    expect(result.buckets[0]!.names).toEqual(["A", "B"]);
    expect(result.buckets.flatMap((b) => b.names)).toEqual(["A", "B", "C"]);
    expect(result.buckets.length).toBe(12);
  });

  test("a long day widens the step so the bars stay readable", () => {
    const result = arrivalBuckets([at(7, 0), at(19, 50)])!;
    expect(result.minutes).toBe(30);
    expect(result.buckets.length).toBeLessThanOrEqual(36);
    expect(result.buckets.at(-1)!.names).toHaveLength(1);
  });
});
