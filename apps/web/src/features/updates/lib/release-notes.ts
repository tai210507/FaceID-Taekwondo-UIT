import { LOCALES, MESSAGES, type Locale } from "@/lib/i18n";
import type { ReleaseNote } from "@/lib/updates";

export type NoteSpan = { style: "text" | "strong" | "em" | "code"; text: string };

export type NoteBlock =
  | { kind: "heading"; spans: NoteSpan[] }
  | { kind: "code"; text: string }
  | { kind: "item"; depth: number; ordinal?: number; spans: NoteSpan[] }
  | { kind: "paragraph"; spans: NoteSpan[] };

const INLINE =
  /`([^`]+)`|\*\*(.+?)\*\*|(?<!\w)__(.+?)__(?!\w)|(?<![\w*])\*(?!\s)(.+?)\*(?![\w*])|(?<!\w)_(?!\s)(.+?)_(?!\w)|\[([^\]]+)\]\([^)]*\)/g;
const GITHUB_REF = /https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/(?:pull|issues)\/(\d+)/g;
// Changesets prefixes each entry with the commit that added it, as in "2288902: fix(desktop): ...".
const COMMIT_PREFIX = /^(?:[0-9a-f]{7,40}:|(?:\[[^\]]+\]\([^)]+\)\s+)+Thanks .+?! -)\s+/;
const GITHUB_CREDIT = / by @[\w-]+ in https:\/\/github\.com\/\S+\/pull\/\d+\s*$/;
// GitHub bodies carry <details> and <br>.
const HTML_TAG = /<\/?[a-z][^>]*>/gi;

/** Splits one line of Markdown into styled spans. Nothing in the result is HTML. */
export function parseSpans(line: string): NoteSpan[] {
  const text = line.replace(GITHUB_REF, "#$1");
  const spans: NoteSpan[] = [];
  const push = (style: NoteSpan["style"], raw: string) => {
    const value = style === "code" ? raw : raw.replace(HTML_TAG, "");
    if (!value) return;
    const last = spans.at(-1);
    if (style === "text" && last?.style === "text") last.text += value;
    else spans.push({ style, text: value });
  };

  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    push("text", text.slice(at, match.index));
    const [, code, strong, strongAlt, em, emAlt, linkLabel] = match;
    if (code !== undefined) push("code", code);
    else if (strong !== undefined || strongAlt !== undefined) push("strong", strong ?? strongAlt!);
    else if (em !== undefined || emAlt !== undefined) push("em", em ?? emAlt!);
    else if (linkLabel) push("text", linkLabel);
    at = match.index + match[0].length;
  }
  push("text", text.slice(at));

  return spans;
}

/** Reads a Changesets or GitHub release body into headings, bullets and paragraphs. Empty or missing notes give no blocks. */
export function parseReleaseNotes(markdown: string | undefined): NoteBlock[] {
  if (!markdown) return [];

  const lines = markdown.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const blocks: NoteBlock[] = [];
  let open: { kind: "item" | "paragraph"; depth: number; ordinal?: number; raw: string } | null =
    null;
  let fenced: string[] | null = null;

  const close = () => {
    if (!open) return;
    const spans = parseSpans(open.raw.trim());
    if (open.kind === "item") {
      blocks.push({ kind: "item", depth: open.depth, ordinal: open.ordinal, spans });
    } else blocks.push({ kind: "paragraph", spans });
    open = null;
  };

  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      close();
      if (fenced) blocks.push({ kind: "code", text: fenced.join("\n") });
      fenced = fenced ? null : [];
      continue;
    }
    if (fenced) {
      fenced.push(line);
      continue;
    }

    if (/^\*\*Full Changelog\*\*:\s*https:\/\/github\.com\/\S+\/compare\//.test(line)) continue;

    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    const item = /^(\s*)(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(line);
    if (!line.trim() || /^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      close();
    } else if (heading) {
      close();
      blocks.push({ kind: "heading", spans: parseSpans(heading[1]!) });
    } else if (item) {
      close();
      const depth = Math.min(2, Math.floor(item[1]!.replace(/\t/g, "  ").length / 2));
      open = {
        kind: "item",
        depth,
        ordinal: item[2] ? Number(item[2]) : undefined,
        raw: item[3]!.replace(COMMIT_PREFIX, "").replace(GITHUB_CREDIT, ""),
      };
    } else if (open) {
      open.raw += ` ${line.trim()}`;
    } else {
      open = { kind: "paragraph", depth: 0, raw: line };
    }
  }
  close();
  if (fenced) blocks.push({ kind: "code", text: fenced.join("\n") });

  return blocks;
}

export type NotesPreview = { visible: NoteBlock[]; hidden: number };

const isTopItem = (block: NoteBlock) => block.kind === "item" && block.depth === 0;

/** Keeps the first `limit` changes with their nested details and drops headings left with nothing under them. A change is a top-level bullet, or a paragraph when the notes have no bullets. */
export function previewNotes(blocks: NoteBlock[], limit: number): NotesPreview {
  const startsChange = blocks.some(isTopItem)
    ? isTopItem
    : (block: NoteBlock) => block.kind === "paragraph";
  const starts = blocks.flatMap((block, index) => (startsChange(block) ? [index] : []));

  if (starts.length <= limit) return { visible: blocks, hidden: 0 };

  const visible = blocks.slice(0, starts[limit]);
  while (visible.at(-1)?.kind === "heading") visible.pop();

  return { visible, hidden: starts.length - limit };
}

const LANGUAGE_HEADINGS = MESSAGES.en.general.shell;

const languageOf = (block: NoteBlock) => {
  if (block.kind !== "heading") return undefined;

  const title = block.spans
    .map((span) => span.text)
    .join("")
    .trim();
  return LOCALES.find((locale) => LANGUAGE_HEADINGS[`language_${locale}`] === title);
};

/** Keeps shared notes and the preferred translation, falling back to the other language. */
export function selectLanguage(blocks: NoteBlock[], locale: Locale): NoteBlock[] {
  const shared: NoteBlock[] = [];
  const sections: Record<Locale, NoteBlock[]> = { en: [], vi: [] };
  let current = shared;
  for (const block of blocks) {
    const language = languageOf(block);
    if (language) current = sections[language];
    else current.push(block);
  }

  if (current === shared) return blocks;

  const fallback = locale === "vi" ? "en" : "vi";
  return shared.concat(sections[locale].length ? sections[locale] : sections[fallback]);
}

/** Joins the releases' notes in one language. Each release gets its version as a heading when there are several. */
export function readReleases(notes: ReleaseNote[], locale: Locale): NoteBlock[] {
  const releases = notes
    .map(({ version, markdown }) => ({
      version,
      blocks: selectLanguage(parseReleaseNotes(markdown), locale),
    }))
    .filter(({ blocks }) => blocks.length > 0);

  if (releases.length <= 1) return releases.flatMap(({ blocks }) => blocks);

  return releases.flatMap(({ version, blocks }) => [
    { kind: "heading", spans: [{ style: "text", text: version }] },
    ...blocks,
  ]);
}
