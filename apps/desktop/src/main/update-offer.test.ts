import { beforeEach, expect, mock, test } from "bun:test";

const DATE = "2026-12-24T15:56:48Z";
const published = [
  "0.2.2-canary.9",
  "0.2.2-canary.10",
  "0.2.2-canary.3",
  "0.2.2-canary.2",
  "0.2.1",
  "0.2.1-canary.2",
  "0.1.3-nightly.10",
].map((version) => ({
  tag_name: `faceid@${version}`,
  body: `Notes ${version}`,
  published_at: DATE,
}));
const netFetch = mock(async () => Response.json(published));

mock.module("electron", () => ({
  app: {},
  BrowserWindow: class {},
  net: { fetch: netFetch },
  screen: {},
  shell: {},
}));
mock.module("./log", () => ({ log: () => {} }));

const { offerReader } = await import("./update-offer");

const note = (version: string) => ({ version, markdown: `Notes ${version}`, date: DATE });
const manifest = (version: string) => ({
  version,
  releaseNotes: `Notes ${version}`,
  releaseDate: DATE,
});

beforeEach(() => {
  netFetch.mockClear();
});

test("orders canary numbers numerically and stops at the installed version", async () => {
  const offer = await offerReader("0.2.2-canary.2")(manifest("0.2.2-canary.10"));

  expect(offer).toEqual({
    version: "0.2.2-canary.10",
    releaseNotes: ["0.2.2-canary.10", "0.2.2-canary.9", "0.2.2-canary.3"].map(note),
  });
});

test("leaves canaries out of a stable update", async () => {
  const offer = await offerReader("0.2.0")(manifest("0.2.2"));

  expect(offer).toEqual({ version: "0.2.2", releaseNotes: ["0.2.2", "0.2.1"].map(note) });
});

test("shows only the offered notes when a channel switch goes back a version", async () => {
  const offer = await offerReader("0.2.2-canary.10")(manifest("0.2.1"));

  expect(offer).toEqual({ version: "0.2.1", releaseNotes: [note("0.2.1")] });
});

test("falls back to the offered release when GitHub fails, then tries again", async () => {
  const readOffer = offerReader("0.2.0");
  netFetch.mockImplementationOnce(async () => new Response("rate limited", { status: 403 }));

  expect(await readOffer(manifest("0.2.2"))).toEqual({
    version: "0.2.2",
    releaseNotes: [note("0.2.2")],
  });
  expect(await readOffer(manifest("0.2.2"))).toEqual({
    version: "0.2.2",
    releaseNotes: ["0.2.2", "0.2.1"].map(note),
  });
});

test("asks GitHub once per offered version", async () => {
  const readOffer = offerReader("0.2.0");

  await readOffer(manifest("0.2.2"));
  await readOffer(manifest("0.2.2"));
  expect(netFetch).toHaveBeenCalledTimes(1);

  await readOffer(manifest("0.2.3"));
  expect(netFetch).toHaveBeenCalledTimes(2);
});
