import { Button } from "@workspace/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslations } from "use-intl";

/** One click flips between light and dark; following the system is left to the command menu. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const label = useTranslations("general")(
    resolvedTheme === "dark" ? "shell.toggle_light" : "shell.toggle_dark"
  );

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon"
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
