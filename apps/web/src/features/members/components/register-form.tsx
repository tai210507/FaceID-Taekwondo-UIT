import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";

import { T } from "@/lib/i18n";

export type RegisterDetails = {
  studentId: string;
  name: string;
  consent: boolean;
  overwrite: boolean;
};

const INPUT =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** The member's details and consent, submitted to start the scan. */
export function RegisterForm({
  id,
  details,
  exists,
  onChange,
  onSubmit,
}: {
  id: string;
  details: RegisterDetails;
  /** The student ID already has a Face ID, so overwriting needs its own consent. */
  exists: boolean;
  onChange: (patch: Partial<RegisterDetails>) => void;
  onSubmit: () => void;
}) {
  const t = useTranslations("general");

  return (
    <form
      id={id}
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Field className="space-y-2">
        <FieldLabel className="text-sm font-medium">
          <T k="register.member_code" />
        </FieldLabel>
        <Input
          className={INPUT}
          value={details.studentId}
          onValueChange={(studentId) => onChange({ studentId })}
          placeholder={t("register.example_id")}
          required
        />
      </Field>
      <Field className="space-y-2">
        <FieldLabel className="text-sm font-medium">
          <T k="register.full_name" />
        </FieldLabel>
        <Input
          className={INPUT}
          value={details.name}
          onValueChange={(name) => onChange({ name })}
          placeholder={t("register.name_placeholder")}
          required
        />
      </Field>
      {exists && (
        <RegisterCheck
          checked={details.overwrite}
          onChange={(overwrite) => onChange({ overwrite })}
        >
          <T k="register.overwrite" />
        </RegisterCheck>
      )}
      <RegisterCheck checked={details.consent} onChange={(consent) => onChange({ consent })}>
        <T k="register.consent" />
      </RegisterCheck>
    </form>
  );
}

function RegisterCheck({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Field className="flex items-start gap-2">
      <Checkbox
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
        className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[4px] border border-input text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary"
      >
        <CheckboxIndicator>
          <Check className="size-3.5" aria-hidden="true" />
        </CheckboxIndicator>
      </Checkbox>
      <FieldLabel className="text-sm leading-snug">{children}</FieldLabel>
    </Field>
  );
}
