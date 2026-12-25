import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useId, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import type { ReleaseNote } from "@/lib/updates";

import { previewNotes, readReleases, type NoteBlock, type NoteSpan } from "../lib/release-notes";

const SPAN_CLASS: Record<NoteSpan["style"], string | undefined> = {
  text: undefined,
  strong: "font-semibold",
  em: "italic",
  code: "rounded-sm bg-muted px-1 font-mono text-[0.6875rem]",
};

const INDENT = ["ml-4", "ml-8", "ml-12"];

const PREVIEW_CHANGES = 3;

function Spans({ spans }: { spans: NoteSpan[] }) {
  return spans.map((span, index) => {
    if (span.style === "text") return span.text;
    const Tag = span.style;
    return (
      <Tag key={index} className={SPAN_CLASS[span.style]}>
        {span.text}
      </Tag>
    );
  });
}

type Item = Extract<NoteBlock, { kind: "item" }>;

type Group = Exclude<NoteBlock, Item> | Item[];

const groupItems = (blocks: NoteBlock[]) =>
  blocks.reduce<Group[]>((groups, block) => {
    const last = groups.at(-1);
    if (block.kind !== "item") groups.push(block);
    else if (Array.isArray(last) && typeof last[0]?.ordinal === typeof block.ordinal) {
      last.push(block);
    } else groups.push([block]);
    return groups;
  }, []);

function Block({ block }: { block: Group }) {
  if (!Array.isArray(block) && block.kind === "code") {
    return (
      <pre className="mt-2 whitespace-pre-wrap rounded bg-muted p-2 first:mt-0">
        <code>{block.text}</code>
      </pre>
    );
  }
  if (Array.isArray(block)) {
    const List = block[0]?.ordinal === undefined ? "ul" : "ol";
    return (
      <List className={cn("mt-1 first:mt-0", List === "ul" ? "list-disc" : "list-decimal")}>
        {block.map((item, index) => (
          <li
            key={index}
            value={item.ordinal}
            className={cn("mt-1 break-words", INDENT[item.depth])}
          >
            <Spans spans={item.spans} />
          </li>
        ))}
      </List>
    );
  }
  if (block.kind === "heading") {
    return (
      <h4 className="mt-3 font-semibold first:mt-0">
        <Spans spans={block.spans} />
      </h4>
    );
  }

  return (
    <p className="mt-2 break-words first:mt-0">
      <Spans spans={block.spans} />
    </p>
  );
}

/** Previews the releases and expands the full notes in place. */
export function UpdateNotes({ notes = [] }: { notes?: ReleaseNote[] }) {
  const t = useTranslations("general");
  const regionId = useId();
  const [expanded, setExpanded] = useState(false);
  const locale = useLocale();
  const blocks = readReleases(notes, locale);
  const preview = previewNotes(blocks, PREVIEW_CHANGES);
  const shown = expanded ? blocks : preview.visible;

  return (
    <div className="flex min-h-0 flex-col">
      <div
        id={regionId}
        tabIndex={0}
        role="region"
        aria-label={t("updates.notes")}
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain px-4 leading-5 wrap-anywhere focus-visible:outline-ring focus-visible:-outline-offset-2",
          preview.hidden > 0 && !expanded ? "pb-1" : "pb-4"
        )}
      >
        {blocks.length === 0 ? (
          <p className="text-muted-foreground">{t("updates.no_notes")}</p>
        ) : (
          groupItems(shown).map((block, index) => <Block key={index} block={block} />)
        )}
      </div>
      {preview.hidden > 0 && (
        <div className={cn("shrink-0 px-4", expanded ? "order-first pb-1" : "pb-3")}>
          <Button
            variant="link"
            size="xs"
            aria-expanded={expanded}
            aria-controls={regionId}
            onClick={() => setExpanded(!expanded)}
            className="h-auto px-0 py-1"
          >
            {expanded ? t("updates.notes_less") : t("updates.more_notes", { n: preview.hidden })}
          </Button>
        </div>
      )}
    </div>
  );
}
