import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createTranslator } from "use-intl";
import { describe, expect, test } from "vite-plus/test";

import { LOCALES, MESSAGES, type Locale, type MessageKey } from "../i18n";

const VIETNAMESE = /[À-ỹ]/u;
const SRC = join(import.meta.dirname, "../..");
const BACKEND = join(import.meta.dirname, "../../../../../packages/backend/convex");
// The model-load error embeds the file name and HTTP status, so it is shown as thrown.
const UNTRANSLATED = new Set(["Không tải được model AI "]);

type Tree = { [key: string]: string | Tree };
const flatten = (tree: Tree, prefix = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[prefix + key, value]] : flatten(value, `${prefix}${key}.`)
  );
const argumentNames = (message: string) =>
  [...new Set([...message.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]))].sort().join();

const messages = Object.fromEntries(
  LOCALES.map((locale) => [locale, flatten(MESSAGES[locale].general)])
) as Record<Locale, [string, string][]>;
const translator = (locale: Locale) =>
  createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: "general",
    onError: (error) => {
      throw error;
    },
  });

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|gen)\.ts$/.test(entry.name) ? [path] : [];
  });
const sources = sourceFiles(SRC).map((file) => readFileSync(file, "utf8"));
const backendSources = sourceFiles(BACKEND)
  .filter((file) => !file.includes("_generated"))
  .map((file) => readFileSync(file, "utf8"));

/** Every string literal, template text and JSX text in a file. */
function texts(code: string): string[] {
  const found: string[] = [];
  let rest = code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
  rest = rest.replace(/`((?:[^`\\]|\\.)*)`/g, (_, body: string) => {
    const parts = body.split(/\$\{([^}]*)\}/);
    found.push(...parts.filter((_, i) => i % 2 === 0));
    return parts.filter((_, i) => i % 2 === 1).join(" ");
  });
  rest = rest.replace(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g, (_, double, single) => {
    found.push(double ?? single);
    return '""';
  });
  for (const [, jsx] of rest.matchAll(/>([^<>{}]+)</g)) found.push(jsx!.trim());
  return found;
}

describe("messages", () => {
  test("English and Vietnamese define the same keys", () => {
    expect(messages.en.map(([key]) => key)).toEqual(messages.vi.map(([key]) => key));
  });

  test("a translation takes the same arguments as the Vietnamese text", () => {
    const vi = new Map(messages.vi);
    const broken = messages.en.filter(
      ([key, text]) => argumentNames(text) !== argumentNames(vi.get(key) ?? "")
    );
    expect(broken.map(([key]) => key)).toEqual([]);
  });

  test("every message formats in both languages", () => {
    for (const locale of LOCALES) {
      const t = translator(locale);
      for (const [key, text] of messages[locale]) {
        const values = Object.fromEntries(
          argumentNames(text)
            .split(",")
            .filter(Boolean)
            .map((name) => [name, 1])
        );
        expect(() =>
          t.markup(key as MessageKey, { ...values, b: (chunks) => chunks })
        ).not.toThrow();
      }
    }
  });

  test("every key is used somewhere in the app or the server", () => {
    const code = [...sources, ...backendSources].join("\n");
    expect(messages.vi.map(([key]) => key).filter((key) => !code.includes(`"${key}"`))).toEqual([]);
  });

  test("every message key the server sends exists", () => {
    const known = new Set(messages.vi.map(([key]) => key));
    const sent = backendSources.flatMap((code) => [...code.matchAll(/"(errors\.[a-z_.]+)"/g)]);
    expect(sent.map((m) => m[1]).filter((key) => !known.has(key!))).toEqual([]);
    expect(sent.length).toBeGreaterThan(0);
  });

  test("no Vietnamese text is left in the code outside the message files", () => {
    const leftovers = sources
      .flatMap(texts)
      .filter((text) => VIETNAMESE.test(text) && !UNTRANSLATED.has(text));
    expect(leftovers).toEqual([]);
  });
});

describe("translations", () => {
  test("English picks the plural form from the count", () => {
    const t = translator("en");
    expect(t("shell.unwritten", { n: 1 })).toBe("1 mark not written");
    expect(t("shell.unwritten", { n: 3 })).toBe("3 marks not written");
  });

  test("Vietnamese fills the count into the one form it has", () => {
    expect(translator("vi")("shell.unwritten", { n: 2 })).toBe("2 lượt chưa ghi");
  });

  test("tags wrap their argument", () => {
    const text = translator("en").markup("register.add_to_sheet_prompt", {
      name: "An",
      id: "1",
      row: 4,
      b: (chunks) => `[${chunks}]`,
    });
    expect(text).toBe("Add [An] (1) to row 4 of the Google Sheet?");
  });
});
