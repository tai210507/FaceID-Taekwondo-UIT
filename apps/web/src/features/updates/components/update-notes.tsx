import { cn } from "@workspace/ui/lib/utils";
import { useFormatter, useLocale, useNow, useTranslations } from "use-intl";

import type { ReleaseNote } from "@/lib/updates";

import { readReleases, type NoteBlock, type NoteSpan } from "../lib/release-notes";

const SPAN_CLASS: Record<NoteSpan["style"], string | undefined> = {
  text: undefined,
  strong: "font-semibold",
  em: "italic",
  code: "rounded-sm bg-muted px-1 font-mono text-[0.6875rem]",
};

const INDENT = ["ml-4", "ml-8", "ml-12"];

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

/** A release's version and how long ago it was published. */
export function ReleaseLabel({ version, date }: { version: string; date?: string }) {
  const format = useFormatter();
  const now = useNow();

  if (!date) return version;

  return `${version} · ${format.relativeTime(new Date(date), { now, style: "narrow" })}`;
}

/** Lists every release's changes. The card's header already names `offered`, so only the others get a label. */
export function UpdateNotes({ offered, notes = [] }: { offered?: string; notes?: ReleaseNote[] }) {
  const t = useTranslations("general");
  const locale = useLocale();
  const releases = readReleases(notes, locale);

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={t("updates.notes")}
      className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4 leading-5 wrap-anywhere focus-visible:outline-ring focus-visible:-outline-offset-2"
    >
      {releases.length === 0 && <p className="text-muted-foreground">{t("updates.no_notes")}</p>}
      {releases.map(({ version, date, blocks }) => (
        <section key={version} className="mt-4 first:mt-0">
          {version !== offered && (
            <h3 className="mb-1 text-muted-foreground">
              <ReleaseLabel version={version} date={date} />
            </h3>
          )}
          <div>
            {groupItems(blocks).map((block, index) => (
              <Block key={index} block={block} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
