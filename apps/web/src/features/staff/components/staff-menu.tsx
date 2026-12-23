import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import {
  EllipsisVertical,
  Info,
  Languages,
  LogOut,
  Monitor,
  Moon,
  MoonStar,
  Sun,
  SunMedium,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { useTranslations } from "use-intl";

import { signOut } from "@/services/auth/hooks";
import { useUpdates } from "@/services/updates/hooks";
import { AboutDialog } from "@/features/updates/components/about-dialog";
import { LOCALES, T, useLocale, type Locale, type MessageKey } from "@/lib/i18n";
import { useStaff } from "@/services/staff/hooks";

const THEMES: { id: string; label: MessageKey; icon: LucideIcon }[] = [
  { id: "light", label: "shell.theme_light", icon: SunMedium },
  { id: "dark", label: "shell.theme_dark", icon: MoonStar },
  { id: "system", label: "shell.theme_system", icon: Monitor },
];

const LANGUAGE_NAMES: Record<Locale, MessageKey> = {
  en: "shell.language_en",
  vi: "shell.language_vi",
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

/** The account menu. It fills its parent's width. `compact` shows the avatar alone. */
export function StaffMenu({ compact }: { compact: boolean }) {
  const me = useStaff();
  const t = useTranslations("general");
  const role = t(me.role);
  const { theme, setTheme } = useTheme();
  const { locale, setLocale } = useLocale();
  // Only the desktop shell reports an installed version, so a browser has no About dialog.
  const inApp = useUpdates() !== null;
  const [aboutOpen, setAboutOpen] = useState(false);

  const avatar = (
    <span className="grid size-8 shrink-0 place-items-center bg-foreground text-xs font-semibold text-background">
      {initials(me.name)}
    </span>
  );

  const who = (
    <span className="min-w-0 flex-1 text-left leading-tight">
      <span className="block truncate text-sm font-medium">{me.name}</span>
      <span className="block truncate text-xs text-muted-foreground">{role}</span>
    </span>
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={t("shell.account", { name: me.name, role })}
            className={cn(
              // Size runs on the sidebar's clock, so the avatar crosses to its rail spot in a straight line.
              "w-full justify-start gap-2.5 overflow-hidden rounded-none font-normal [transition:height_200ms_linear,padding_200ms_linear,background-color_150ms,color_150ms]",
              compact ? "h-9 p-px" : "h-13.5 p-2"
            )}
          />
        }
      >
        {avatar}
        <span
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2.5 transition-[opacity,visibility] duration-200 ease-linear",
            compact && "invisible opacity-0"
          )}
        >
          {who}
          <EllipsisVertical className="text-muted-foreground" />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? "bottom" : "right"}
        align="end"
        sideOffset={compact ? 4 : 12}
        className="w-60"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-2.5 text-foreground">
            {avatar}
            {who}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Sun className="dark:hidden" />
            <Moon className="hidden dark:block" />
            <T k="shell.appearance" />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-36" alignOffset={0}>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              {THEMES.map(({ id, label, icon: Icon }) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  <T k={label} />
                  <Icon className="text-muted-foreground" />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Languages />
            <T k="language" />
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="min-w-32" alignOffset={-32}>
            <DropdownMenuRadioGroup value={locale} onValueChange={(id) => setLocale(id as Locale)}>
              {LOCALES.map((id) => (
                <DropdownMenuRadioItem key={id} value={id}>
                  <T k={LANGUAGE_NAMES[id]} />
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {inApp && (
          <DropdownMenuItem onClick={() => setAboutOpen(true)}>
            <Info />
            <T k="updates.about" />
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => signOut()}>
          <LogOut />
          <T k="logout" />
        </DropdownMenuItem>
      </DropdownMenuContent>
      {/* Not inside the popup, which unmounts when the menu closes. */}
      {inApp && <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />}
    </DropdownMenu>
  );
}
