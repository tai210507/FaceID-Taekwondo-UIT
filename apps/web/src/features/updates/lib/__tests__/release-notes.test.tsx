import { renderToStaticMarkup } from "react-dom/server";
import { IntlProvider } from "use-intl";
import { describe, expect, test } from "vite-plus/test";

import { MESSAGES, type Locale } from "@/lib/i18n";

import { UpdateNotes } from "../../components/update-notes";
import { parseReleaseNotes, parseSpans } from "../release-notes";

const render = (markdown: string | undefined, locale: Locale = "en") =>
  renderToStaticMarkup(
    <IntlProvider locale={locale} messages={MESSAGES[locale]} timeZone="Asia/Ho_Chi_Minh">
      <UpdateNotes markdown={markdown} />
    </IntlProvider>
  );

describe("release notes", () => {
  test("reads a Changesets body into headings and bullets without commit hashes", () => {
    const body = [
      "## 0.2.1",
      "",
      "### Patch Changes",
      "",
      "- 2288902: fix(desktop): switch Windows feeds through `electron-updater`",
      "- 7fa06e9: **web** explain the restart",
      "  and disable competing update actions",
      "  - nested detail",
    ].join("\n");

    expect(parseReleaseNotes(body)).toEqual([
      { kind: "heading", spans: [{ style: "text", text: "0.2.1" }] },
      { kind: "heading", spans: [{ style: "text", text: "Patch Changes" }] },
      {
        kind: "item",
        depth: 0,
        spans: [
          { style: "text", text: "fix(desktop): switch Windows feeds through " },
          { style: "code", text: "electron-updater" },
        ],
      },
      {
        kind: "item",
        depth: 0,
        spans: [
          { style: "strong", text: "web" },
          { style: "text", text: " explain the restart and disable competing update actions" },
        ],
      },
      { kind: "item", depth: 1, spans: [{ style: "text", text: "nested detail" }] },
    ]);
  });

  test("keeps link labels and removes GitHub author credits", () => {
    const body = [
      "<!-- Release notes generated using configuration in .github/release.yml -->",
      "## What's Changed",
      "* Faster check-in by @tai in https://github.com/tai210507/tku-face-id/pull/48",
      "",
      "**Full Changelog**: [v0.2.0...v0.2.1](https://github.com/x/y/compare/v0.2.0...v0.2.1)",
    ].join("\r\n");

    expect(parseReleaseNotes(body)).toEqual([
      { kind: "heading", spans: [{ style: "text", text: "What's Changed" }] },
      {
        kind: "item",
        depth: 0,
        spans: [{ style: "text", text: "Faster check-in" }],
      },
      {
        kind: "paragraph",
        spans: [
          { style: "strong", text: "Full Changelog" },
          { style: "text", text: ": v0.2.0...v0.2.1" },
        ],
      },
    ]);
  });

  test("keeps the change and drops generated Changesets credits and GitHub comparison URLs", () => {
    const html = render(
      [
        "### Patch Changes",
        "- [#48](https://github.com/x/y/pull/48) [`7fa06e9`](https://github.com/x/y/commit/7fa06e9) Thanks [@tai](https://github.com/tai)! - Switch channels",
        "",
        "**Full Changelog**: https://github.com/x/y/compare/v1...v2",
      ].join("\n")
    );

    expect(html).toContain(">Switch channels</li>");
    expect(html).not.toMatch(/7fa06e9|@tai|Full Changelog|github\.com/);
  });

  test("reads emphasis but leaves snake_case and arithmetic alone", () => {
    expect(parseSpans("_new_ *camera* face_id_score 2 * 3 * 4")).toEqual([
      { style: "em", text: "new" },
      { style: "text", text: " " },
      { style: "em", text: "camera" },
      { style: "text", text: " face_id_score 2 * 3 * 4" },
    ]);
  });

  test("gives no blocks for missing or blank notes", () => {
    expect(parseReleaseNotes(undefined)).toEqual([]);
    expect(parseReleaseNotes("\n  \n<!-- empty -->")).toEqual([]);
  });

  test("renders markup in a body as text, never as HTML", () => {
    const html = render('- <img src=x onerror="alert(1)">**bold** `<script>`');

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).toContain("<strong");
    expect(html).toContain("&lt;script&gt;</code>");
  });

  test("groups bullets into one list between headings", () => {
    const html = render("### Fixes\n- one\n- two\n\nThanks!");

    expect(html.match(/<ul/g)).toHaveLength(1);
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toMatch(/<h4[^>]*>Fixes<\/h4>.*<p[^>]*>Thanks!<\/p>/);
  });

  test("preserves numbered steps and indentation inside a code block", () => {
    const html = render("1. Download\n2. Restart\n\n~~~\nconfig:\n  enabled: true\n~~~");

    expect(html).toMatch(/<ol[^>]*>.*value="1".*value="2".*<\/ol>/);
    expect(html).toContain("<code>config:\n  enabled: true</code>");
  });

  test("says there are no notes in the staff's language", () => {
    expect(render(undefined)).toContain("No release notes for this version.");
    expect(render("", "vi")).toContain(MESSAGES.vi.general.updates.no_notes);
    expect(render(undefined)).toContain('aria-label="Release notes"');
  });
});
