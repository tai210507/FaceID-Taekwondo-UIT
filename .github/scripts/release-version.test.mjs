import { describe, expect, test } from "bun:test";
import {
  changelogSection,
  parseLsRemote,
  planRelease,
  previousRelease,
} from "./release-version.mjs";

const tag = (name, sha = `sha-${name}`) => ({ name: `faceid@${name}`, sha });
const shipped = [tag("0.1.0"), tag("0.1.1"), tag("0.1.2")];
const canary = (input) =>
  planRelease({
    channel: "canary",
    packageVersion: "0.1.2",
    tags: shipped,
    headSha: "head",
    ...input,
  });

describe("canary", () => {
  test("no tags at all starts at the package.json version", () => {
    expect(canary({ tags: [] })).toEqual({
      version: "0.1.2-canary.1",
      tag: "faceid@0.1.2-canary.1",
      sha: "head",
      prerelease: true,
    });
  });

  test("the first canary after a stable release is the next patch", () => {
    expect(canary({})).toMatchObject({
      version: "0.1.3-canary.1",
      tag: "faceid@0.1.3-canary.1",
    });
  });

  test("the counter bumps past the highest canary or legacy nightly of the same base", () => {
    const tags = [
      ...shipped,
      tag("0.1.3-nightly.1"),
      tag("0.1.3-canary.10"),
      tag("0.1.3-canary.2"),
      tag("0.1.1-canary.40"),
    ];
    expect(canary({ tags })).toMatchObject({
      version: "0.1.3-canary.11",
    });
  });

  test("the counter resets on the next patch after a stable promotion", () => {
    const tags = [...shipped, tag("0.1.3-canary.1"), tag("0.1.3-canary.2"), tag("0.1.3")];
    expect(canary({ tags })).toMatchObject({ version: "0.1.4-canary.1" });
    expect(canary({ tags, packageVersion: "0.1.3" })).toMatchObject({
      version: "0.1.4-canary.1",
    });
  });

  test("pending changesets that bumped package.json move the base", () => {
    const tags = [...shipped, tag("0.1.3-canary.4")];
    expect(canary({ tags, packageVersion: "0.1.3" })).toMatchObject({
      version: "0.1.3-canary.5",
    });
    expect(canary({ tags, packageVersion: "0.2.0" })).toMatchObject({
      version: "0.2.0-canary.1",
    });
  });

  test("no new commit hands back the latest canary", () => {
    const tags = [...shipped, tag("0.1.3-canary.1", "old"), tag("0.1.3-canary.2", "head")];
    expect(canary({ tags })).toEqual({
      version: "0.1.3-canary.2",
      tag: "faceid@0.1.3-canary.2",
      sha: "head",
      prerelease: true,
    });
  });

  test("tags of other shapes are ignored", () => {
    const tags = [...shipped, tag("0.1.3-beta.1"), { name: "v0.1.3", sha: "x" }];
    expect(canary({ tags })).toMatchObject({ version: "0.1.3-canary.1" });
  });

  test("a package.json version that is not x.y.z is rejected", () => {
    expect(() => canary({ packageVersion: "0.1.3-canary.1" })).toThrow("not x.y.z");
  });
});

describe("stable", () => {
  const stable = (tags) =>
    planRelease({ channel: "stable", packageVersion: "0.1.2", tags, headSha: "head" });

  test("promotes the latest canary's base at that canary's commit", () => {
    const tags = [
      ...shipped,
      tag("0.1.3-canary.2", "n2"),
      tag("0.1.3-canary.3", "n3"),
      tag("0.1.3-nightly.1", "n1"),
    ];
    expect(stable(tags)).toEqual({
      version: "0.1.3",
      tag: "faceid@0.1.3",
      sha: "n3",
      prerelease: false,
      canaryTag: "faceid@0.1.3-canary.3",
    });
  });

  test("the latest canary is the highest base, then the highest counter", () => {
    const tags = [tag("0.1.3-canary.9", "old"), tag("0.1.4-canary.1", "new")];
    expect(stable(tags)).toMatchObject({ version: "0.1.4", sha: "new" });
  });

  test("fails with no canary to promote", () => {
    expect(() => stable(shipped)).toThrow("No canary to promote");
  });
});

describe("parseLsRemote", () => {
  test("maps each tag to its commit, annotated or lightweight", () => {
    const text = [
      "aaa\trefs/tags/faceid@0.1.0",
      "ccc\trefs/tags/faceid@0.1.0^{}",
      "bbb\trefs/tags/faceid@0.1.3-canary.1",
      "",
    ].join("\n");
    expect(parseLsRemote(text)).toEqual([
      { name: "faceid@0.1.0", sha: "ccc" },
      { name: "faceid@0.1.3-canary.1", sha: "bbb" },
    ]);
  });
});

describe("changelogSection", () => {
  const changelog =
    "# faceid\n\n## 0.1.3\n\n### Patch Changes\n\n- Fix a thing.\n\n## 0.1.2\n\n- Older.\n";

  test("returns the body of the version's section", () => {
    expect(changelogSection(changelog, "0.1.3")).toBe("### Patch Changes\n\n- Fix a thing.");
    expect(changelogSection(changelog, "0.1.2")).toBe("- Older.");
  });

  test("returns undefined when the section is missing", () => {
    expect(changelogSection(changelog, "0.1.4")).toBeUndefined();
  });
});

describe("previousRelease", () => {
  const tags = [
    tag("0.1.3-nightly.9", "nightly"),
    tag("0.2.0", "stable"),
    tag("0.2.1-canary.1", "c1"),
    tag("0.2.1-canary.2", "c2"),
  ];
  const reachable =
    (...shas) =>
    (sha) =>
      shas.includes(sha);

  test("picks the newest reachable canary", () => {
    expect(previousRelease(tags, "head", reachable("nightly", "stable", "c1", "c2"))?.name).toBe(
      "faceid@0.2.1-canary.2"
    );
  });

  test("skips a canary on another branch and the rerun's own tag", () => {
    expect(previousRelease(tags, "c2", reachable("nightly", "c2"))?.name).toBe(
      "faceid@0.1.3-nightly.9"
    );
  });

  test("falls back to stable, then to the whole history", () => {
    expect(previousRelease(tags, "head", reachable("stable"))?.name).toBe("faceid@0.2.0");
    expect(previousRelease(tags, "head", reachable())).toBeUndefined();
  });
});
