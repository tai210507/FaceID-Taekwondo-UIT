import { Button } from "@tku-face-id/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@tku-face-id/ui/components/dropdown-menu";
import { cn } from "@tku-face-id/ui/lib/utils";
import { EllipsisVertical, LogOut } from "lucide-react";
import { useTranslations } from "use-intl";

import { authClient } from "@/lib/auth-client";
import { T } from "@/lib/i18n";
import { useStaff } from "@/lib/staff";

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

/** The signed-in account: the sidebar's last row, or just the avatar on phones and in the collapsed rail. */
export function UserMenu({ compact }: { compact: boolean }) {
  const me = useStaff();
  const t = useTranslations("general");
  const role = t(me.role);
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
              "h-auto gap-2.5 font-normal",
              compact ? "size-9 p-0" : "w-full p-2 data-popup-open:bg-muted"
            )}
          />
        }
      >
        {avatar}
        {!compact && (
          <>
            {who}
            <EllipsisVertical className="text-muted-foreground" />
          </>
        )}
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
        <DropdownMenuItem onClick={() => authClient.signOut()}>
          <LogOut />
          <T k="logout" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
