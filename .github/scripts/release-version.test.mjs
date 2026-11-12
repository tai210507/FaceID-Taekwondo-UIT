import { describe, expect, test } from "bun:test";
import { changelogSection, parseLsRemote, planRelease } from "./release-version.mjs";

const tag = (name, sha = `sha-${name}`) => ({ name: `faceid@${name}`, sha });
const shipped = [tag("0.1.0"), tag("0.1.1"), tag("0.1.2")];
const nightly = (input) =>
  planRelease({
    channel: "nightly",
    packageVersion: "0.1.2",
    tags: shipped,
    headSha: "head",
    ...input,
  });

describe("nightly", () => {
  test("no tags at all starts at the package.json version", () => {
    expect(nightly({ tags: [] })).toEqual({
      version: "0.1.2-nightly.1",
      tag: "faceid@0.1.2-nightly.1",
      sha: "head",
      fileVersion: "0.1.2.1",
      prerelease: true,
    });
  });

  test("the first nightly after a stable release is the next patch", () => {
    expect(nightly({})).toMatchObject({
      version: "0.1.3-nightly.1",
      tag: "faceid@0.1.3-nightly.1",
      fileVersion: "0.1.3.1",
    });
  });

  test("the counter bumps past the highest nightly of the same base", () => {
    const tags = [
      ...shipped,
      tag("0.1.3-nightly.1"),
      tag("0.1.3-nightly.10"),
      tag("0.1.3-nightly.2"),
      tag("0.1.1-nightly.40"),
    ];
    expect(nightly({ tags })).toMatchObject({
      version: "0.1.3-nightly.11",
      fileVersion: "0.1.3.11",
    });
  });

  test("the counter resets on the next patch after a stable promotion", () => {
    const tags = [...shipped, tag("0.1.3-nightly.1"), tag("0.1.3-nightly.2"), tag("0.1.3")];
    expect(nightly({ tags })).toMatchObject({ version: "0.1.4-nightly.1" });
    expect(nightly({ tags, packageVersion: "0.1.3" })).toMatchObject({
      version: "0.1.4-nightly.1",
    });
  });

  test("pending changesets that bumped package.json move the base", () => {
    const tags = [...shipped, tag("0.1.3-nightly.4")];
    expect(nightly({ tags, packageVersion: "0.1.3" })).toMatchObject({
      version: "0.1.3-nightly.5",
    });
    expect(nightly({ tags, packageVersion: "0.2.0" })).toMatchObject({
      version: "0.2.0-nightly.1",
      fileVersion: "0.2.0.1",
    });
  });

  test("no new commit hands back the latest nightly", () => {
    const tags = [...shipped, tag("0.1.3-nightly.1", "old"), tag("0.1.3-nightly.2", "head")];
    expect(nightly({ tags })).toEqual({
      version: "0.1.3-nightly.2",
      tag: "faceid@0.1.3-nightly.2",
      sha: "head",
      fileVersion: "0.1.3.2",
      prerelease: true,
    });
  });

  test("tags of other shapes are ignored", () => {
    const tags = [...shipped, tag("0.1.3-beta.1"), { name: "v0.1.3", sha: "x" }];
    expect(nightly({ tags })).toMatchObject({ version: "0.1.3-nightly.1" });
  });

  test("a package.json version that is not x.y.z is rejected", () => {
    expect(() => nightly({ packageVersion: "0.1.3-nightly.1" })).toThrow("not x.y.z");
  });
});

describe("stable", () => {
  const stable = (tags) =>
    planRelease({ channel: "stable", packageVersion: "0.1.2", tags, headSha: "head" });

  test("promotes the latest nightly's base at that nightly's commit", () => {
    const tags = [
      ...shipped,
      tag("0.1.3-nightly.2", "n2"),
      tag("0.1.3-nightly.3", "n3"),
      tag("0.1.3-nightly.1", "n1"),
    ];
    expect(stable(tags)).toEqual({
      version: "0.1.3",
      tag: "faceid@0.1.3",
      sha: "n3",
      fileVersion: "0.1.3.0",
      prerelease: false,
      nightlyTag: "faceid@0.1.3-nightly.3",
    });
  });

  test("the latest nightly is the highest base, then the highest counter", () => {
    const tags = [tag("0.1.3-nightly.9", "old"), tag("0.1.4-nightly.1", "new")];
    expect(stable(tags)).toMatchObject({ version: "0.1.4", sha: "new" });
  });

  test("fails with no nightly to promote", () => {
    expect(() => stable(shipped)).toThrow("No nightly to promote");
  });
});

describe("parseLsRemote", () => {
  test("maps each tag to its commit, annotated or lightweight", () => {
    const text = [
      "aaa\trefs/tags/faceid@0.1.0",
      "ccc\trefs/tags/faceid@0.1.0^{}",
      "bbb\trefs/tags/faceid@0.1.3-nightly.1",
      "",
    ].join("\n");
    expect(parseLsRemote(text)).toEqual([
      { name: "faceid@0.1.0", sha: "ccc" },
      { name: "faceid@0.1.3-nightly.1", sha: "bbb" },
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
