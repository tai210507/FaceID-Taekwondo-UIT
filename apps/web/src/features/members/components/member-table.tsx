import { Checkbox } from "@workspace/ui/components/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@workspace/ui/components/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { PresentAt } from "@/components/present-at";
import { DATE_LOCALE, T, useLocale } from "@/lib/i18n";
import type { Member } from "@/services/members/hooks";

export function MemberTableEmpty({
  title,
  description,
}: {
  title: ReactNode;
  description: ReactNode;
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The member list. With `selected`, each row gets a checkbox for bulk deletion. */
export function MemberTable({
  members,
  presentAt,
  selected,
  onSelect,
}: {
  members: Member[];
  presentAt: ReadonlyMap<string, number>;
  selected: ReadonlySet<string> | undefined;
  onSelect: (studentIds: string[], on: boolean) => void;
}) {
  const t = useTranslations("general");
  const { locale } = useLocale();

  return (
    <div className="px-3 pb-2">
      <Table aria-label={t("members_page.list")}>
        <TableHeader>
          <TableRow>
            {selected && (
              <TableHead className="w-10">
                <Checkbox
                  aria-label={t("members_page.select_all")}
                  checked={members.every((m) => selected.has(m.studentId))}
                  onCheckedChange={(on) =>
                    onSelect(
                      members.map((m) => m.studentId),
                      on
                    )
                  }
                />
              </TableHead>
            )}

            <TableHead>
              <T k="name" />
            </TableHead>
            <TableHead>
              <T k="student_id" />
            </TableHead>
            <TableHead>
              <T k="today" />
            </TableHead>
            <TableHead className="hidden text-right sm:table-cell">
              <T k="members_page.registered_on" />
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {members.map((m) => (
            <TableRow key={m.studentId} data-state={selected?.has(m.studentId) && "selected"}>
              {selected && (
                <TableCell>
                  <Checkbox
                    aria-label={t("members_page.select_member", { name: m.name })}
                    checked={selected.has(m.studentId)}
                    onCheckedChange={(on) => onSelect([m.studentId], on)}
                  />
                </TableCell>
              )}
              <TableCell className="font-medium">{m.name}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">{m.studentId}</TableCell>
              <TableCell className="whitespace-nowrap tabular-nums">
                {presentAt.has(m.studentId) ? (
                  <span className="flex items-center gap-1.5">
                    <PresentAt time={presentAt.get(m.studentId)} />
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                {new Date(m.createdAt).toLocaleDateString(DATE_LOCALE[locale])}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
