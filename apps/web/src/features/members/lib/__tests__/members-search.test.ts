import { expect, test } from "vite-plus/test";

import {
  compareMemberNames,
  matchesMemberSearch,
  MembersSearchSchema,
} from "@/features/members/lib/members-search";

const an = { name: "Nguyễn Văn An", studentId: "K19-042" };

test("a search ignores tone marks and matches the student ID", () => {
  expect(matchesMemberSearch(an, "nguyen")).toBe(true);
  expect(matchesMemberSearch(an, "k19")).toBe(true);
  expect(matchesMemberSearch(an, "  ")).toBe(true);
  expect(matchesMemberSearch(an, "binh")).toBe(false);
});

test("names sort by given name, then by full name", () => {
  const names = ["Trần Thị Bình", "Nguyễn Văn An", "Lê Minh Ánh", "Phạm An"];
  expect(names.toSorted(compareMemberNames)).toEqual([
    "Nguyễn Văn An",
    "Phạm An",
    "Lê Minh Ánh",
    "Trần Thị Bình",
  ]);
});

test("a malformed URL falls back to the defaults instead of failing", () => {
  expect(
    MembersSearchSchema.parse({ q: "an", today: "later", page: 0, perPage: 7, sort: "name" })
  ).toEqual({ q: "an" });
  expect(
    MembersSearchSchema.parse({
      today: "present",
      page: 2,
      perPage: 50,
      sort: [{ id: "name", desc: true }],
    })
  ).toEqual({ today: "present", page: 2, perPage: 50, sort: [{ id: "name", desc: true }] });
});
