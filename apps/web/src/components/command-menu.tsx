import { useNavigate } from "@tanstack/react-router";
import { api } from "@tku-face-id/backend/convex/_generated/api";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@tku-face-id/ui/components/command";
import { Kbd } from "@tku-face-id/ui/components/kbd";
import { useQuery } from "convex/react";
import {
  CornerDownLeft,
  ExternalLink,
  LogOut,
  Monitor,
  Moon,
  ScanFace,
  Settings,
  Sun,
  User,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { clock } from "@/components/arrival-chart";
import { Brackets } from "@/components/panel";
import { useTheme } from "@/context/theme-provider";
import { authClient } from "@/lib/auth-client";
import { useClubDate } from "@/lib/club-date";
import { openExternal } from "@/lib/external-links";
import { useTranslations } from "use-intl";

import { T, type MessageKey } from "@/lib/i18n";

export const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";

/** Vietnamese without tone marks, so "nguyen" finds "Nguyễn". */
export const fold = (s: string) =>
  s.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");

// Item values are "<kind>:<text>"; the kind picks the footer's Enter label and is left out of matching.
type Kind = "page" | "action" | "person";
const ENTER_LABEL: Record<Kind, MessageKey> = {
  page: "command.open_page",
  action: "command.run",
  person: "command.view_member",
};

const filter = (value: string, search: string, keywords?: string[]) =>
  fold([value.slice(value.indexOf(":") + 1), ...(keywords ?? [])].join(" ")).includes(
    fold(search.trim())
  )
    ? 1
    : 0;

const PAGES = [
  { to: "/", label: "attendance", icon: ScanFace },
  { to: "/members", label: "members", icon: Users },
  { to: "/settings", label: "settings", icon: Settings },
] as const;

const THEMES = [
  { id: "light", label: "command.light_theme", icon: Sun },
  { id: "dark", label: "command.dark_theme", icon: Moon },
  { id: "system", label: "command.system_theme", icon: Monitor },
] as const;

const OPEN_EVENT = "tku-face-id:command-menu";

export const openCommandMenu = () => window.dispatchEvent(new Event(OPEN_EVENT));

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const t = useTranslations("general");
  const { theme, setTheme } = useTheme();
  const members = useQuery(api.members.list);
  const today = useQuery(api.attendance.byDate, { date: useClubDate() });
  const sheet = useQuery(api.sheets.current);
  // People only appear once something is typed, so an empty box shows the short list of pages and actions.
  const [query, setQuery] = useState("");
  const presentAt = useMemo(
    () => new Map(today?.map((row) => [row.studentId, row.markedAt])),
    [today]
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  const run = (action: () => unknown) => () => {
    setOpen(false);
    action();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => !isOpen && setQuery("")}
      modal="trap-focus"
      title={t("search")}
      description={t("command.description")}
      className="p-1 sm:max-w-xl"
    >
      <CommandFrame>
        <div className="relative m-1">
          <Brackets className="z-10" />
          <CommandInput
            placeholder={t("command.placeholder")}
            value={query}
            onValueChange={setQuery}
          />
        </div>
        <div className="mx-1 bg-background ring-1 ring-border dark:bg-background/50">
          <CommandList>
            <CommandEmpty>
              <T k="command.empty" />
            </CommandEmpty>
            <CommandGroup heading={<T k="command.pages" />}>
              {PAGES.map(({ to, label, icon: Icon }) => (
                <CommandItem
                  key={to}
                  value={`page:${t(label)}`}
                  onSelect={run(() => navigate({ to }))}
                >
                  <Icon />
                  <T k={label} />
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading={<T k="command.actions" />}>
              {sheet && (
                <CommandItem
                  value={`action:${t("open_sheet")}`}
                  keywords={[sheet.tab]}
                  onSelect={run(() =>
                    openExternal(`https://docs.google.com/spreadsheets/d/${sheet.spreadsheetId}`)
                  )}
                >
                  <ExternalLink />
                  <T k="open_sheet" />
                  <Trailing>{sheet.tab}</Trailing>
                </CommandItem>
              )}
              {THEMES.map(({ id, label, icon: Icon }) => (
                <CommandItem
                  key={id}
                  value={`action:${t(label)}`}
                  keywords={["theme", t("command.theme_keywords")]}
                  data-checked={theme === id}
                  onSelect={run(() => setTheme(id))}
                >
                  <Icon />
                  <T k={label} />
                </CommandItem>
              ))}
              <CommandItem
                value={`action:${t("logout")}`}
                onSelect={run(() => authClient.signOut())}
              >
                <LogOut />
                <T k="logout" />
              </CommandItem>
            </CommandGroup>
            {query.trim() && members && members.length > 0 && (
              <CommandGroup heading={<T k="members" />}>
                {members.map((m) => (
                  <CommandItem
                    key={m.studentId}
                    value={`person:${m.name} ${m.studentId}`}
                    onSelect={run(() => navigate({ to: "/members", search: { q: m.studentId } }))}
                  >
                    <User />
                    <span className="min-w-0 truncate">{m.name}</span>
                    <span className="text-muted-foreground tabular-nums">{m.studentId}</span>
                    <Trailing>
                      {presentAt.has(m.studentId) && (
                        <>
                          <span className="size-1.5 bg-brand" aria-hidden />
                          <T k="present_at" values={{ time: clock(presentAt.get(m.studentId)!) }} />
                        </>
                      )}
                    </Trailing>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </div>
      </CommandFrame>
    </CommandDialog>
  );
}

/**
 * Holds the highlighted item for the footer's Enter label. The items come in as children, so moving the highlight
 * re-renders this frame and the footer, not every item.
 */
function CommandFrame({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState("");
  return (
    <Command
      filter={filter}
      loop
      value={selected}
      onValueChange={setSelected}
      className="bg-muted/50 gap-2 dark:bg-popover"
    >
      {children}
      <footer className="flex items-center justify-end gap-2 p-1 text-xs font-medium">
        <div className="flex shrink-0 items-center gap-2 max-sm:hidden">
          <span>
            {
              <T
                k={
                  ENTER_LABEL[selected.slice(0, selected.indexOf(":")) as Kind] ?? "command.select"
                }
              />
            }
          </span>
          <Kbd>
            <CornerDownLeft />
          </Kbd>
          <span className="h-4 w-px bg-border" aria-hidden />
          <span className="text-muted-foreground">
            <T k="command.close" />
          </span>
          <Kbd>Esc</Kbd>
        </div>
      </footer>
    </Command>
  );
}

/** Right-aligned secondary text in an item, which also hides the item's check mark. */
function Trailing({ children }: { children: ReactNode }) {
  return (
    <span
      data-slot="command-shortcut"
      className="ml-auto flex shrink-0 items-center gap-1.5 text-muted-foreground tabular-nums"
    >
      {children}
    </span>
  );
}
