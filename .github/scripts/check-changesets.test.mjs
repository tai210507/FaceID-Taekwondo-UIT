import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readReleaseEntries, releaseNotes } from "./check-changesets.mjs";

const root = mkdtempSync(join(tmpdir(), "faceid-changesets-"));
mkdirSync(join(root, ".changeset"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const en = "EN: **Update preview:** View all changes in the app.";
const vi = "VI: **Xem trước bản cập nhật:** Xem mọi thay đổi trong ứng dụng.";

function readEntry(body) {
  const file = join(root, ".changeset", "preview.md");
  writeFileSync(file, '---\n"faceid": patch\n---\n\n' + body + "\n");
  return readReleaseEntries(root);
}

test("keeps titles and descriptions paired across languages", async () => {
  expect([...(await readEntry(en + "\r\n\r\n" + vi)).values()]).toEqual([
    { en: en.slice(4), vi: vi.slice(4) },
  ]);
});

test("builds matching lists for desktop changes only", async () => {
  const dir = join(root, ".changeset");
  writeFileSync(join(dir, "README.md"), "Contributor instructions");
  writeFileSync(join(dir, "web.md"), "---\nweb: patch\n---\n\nOther package");
  await readEntry(en + "\n\n" + vi);
  writeFileSync(
    join(dir, "second.md"),
    "---\nfaceid: minor\n---\n\nEN: **Two:** More.\n\nVI: **Hai:** Thêm."
  );

  expect(await releaseNotes(root)).toBe(
    [
      "## English",
      "",
      "- **Update preview:** View all changes in the app.",
      "- **Two:** More.",
      "",
      "## Tiếng Việt",
      "",
      "- **Xem trước bản cập nhật:** Xem mọi thay đổi trong ứng dụng.",
      "- **Hai:** Thêm.",
    ].join("\n")
  );
});

test.each([
  en,
  vi,
  en + "\n" + vi,
  en + "\n\n" + vi + "\n\n" + vi,
  en + "\n\nVI: Không có tiêu đề.",
  "EN: **Preview.** Read the notes.\n\n" + vi,
  "EN: **:** Read the notes.\n\n" + vi,
  "EN: **Preview:**\n\n" + vi,
])("rejects an invalid entry and names the file for %s", async (body) => {
  await expect(readEntry(body)).rejects.toThrow(".changeset/preview.md");
});
