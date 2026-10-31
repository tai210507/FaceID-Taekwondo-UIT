import { Button } from "@tku-face-id/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@tku-face-id/ui/components/tooltip";
import { Moon, Sun } from "lucide-react";
import { useTranslations } from "use-intl";

import { Segmented } from "@/components/segmented";
import { useTheme } from "@/context/theme-provider";
import { LOCALES, useLocale } from "@/lib/i18n";

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  return (
    <div className="md:ml-auto">
      <Segmented
        label={useTranslations("general")("language")}
        options={LOCALES.map((id) => ({ id, label: id.toUpperCase() }))}
        value={locale}
        onChange={setLocale}
      />
    </div>
  );
}

/** One click flips between light and dark; following the system is left to the command menu. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const label = useTranslations("general")(
    resolvedTheme === "dark" ? "shell.switch_to_light" : "shell.switch_to_dark",
  );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label={label}
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          />
        }
      >
        <Sun className="dark:hidden" strokeWidth={1.75} />
        <Moon className="hidden dark:block" strokeWidth={1.75} />
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
