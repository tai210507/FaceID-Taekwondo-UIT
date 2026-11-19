import { Button } from "@workspace/ui/components/button";
import { FieldGroup, FieldSet } from "@workspace/ui/components/field";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";

import type { ComboboxData } from "@/components/form/form-combobox";
import { withForm } from "@/components/form/hooks";
import { errorMessage } from "@/lib/errors";
import { T } from "@/lib/i18n";
import { type SheetPerson, useSheetPeople } from "@/services/sheets/hooks";

import type { RegisterDetails, RegisterSource } from "../lib/validations";

export const EMPTY_DETAILS: RegisterDetails = {
  source: "sheet",
  studentId: "",
  name: "",
  consent: false,
  overwrite: false,
};

type SheetPeople = { list: SheetPerson[]; error?: ReactNode } | null;

/** The member's details and consent, submitted to start the scan. */
export const RegisterForm = withForm({
  defaultValues: EMPTY_DETAILS,
  props: { id: "", existingIds: new Set<string>() as ReadonlySet<string> },
  render: function RegisterFormFields({ form, id, existingIds }) {
    const t = useTranslations("general");
    const listPeople = useSheetPeople();
    const [people, setPeople] = useState<SheetPeople>(null);

    useEffect(() => {
      let live = true;
      listPeople().then(
        (list) => {
          if (!live) return;
          setPeople({ list });
        },
        (error) => live && setPeople({ list: [], error: errorMessage(error) })
      );
      return () => {
        live = false;
      };
    }, [listPeople]);

    const items: ComboboxData[] = (people?.list ?? []).map((p) => ({
      value: p.studentId,
      label: `${p.name} · ${p.studentId}`,
    }));

    // resetField, not setFieldValue: the swapped-in fields start untouched, so they show no errors yet.
    const switchTo = (source: RegisterSource) => {
      form.setFieldValue("source", source);
      form.resetField("studentId");
      form.resetField("name");
      form.resetField("overwrite");
    };

    return (
      <form
        id={id}
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldSet>
          <form.Subscribe selector={(s) => s.values.source}>
            {(source) =>
              source === "sheet" ? (
                <FieldGroup className="gap-2">
                  <form.AppField name="studentId">
                    {(field) => (
                      <field.Combobox
                        label={<T k="register.member" />}
                        trigger="input"
                        data={items}
                        pending={!people}
                        placeholder={t("register.choose_member")}
                        empty={people?.error ?? <T k="register.no_match" />}
                        onValueChange={(item) => {
                          const person = people?.list.find((p) => p.studentId === item?.value);
                          form.setFieldValue("name", person?.name ?? "");
                        }}
                      />
                    )}
                  </form.AppField>
                  <RegisterSwitch onClick={() => switchTo("new")}>
                    <T k="register.add_new" />
                  </RegisterSwitch>
                </FieldGroup>
              ) : (
                <FieldGroup>
                  <form.AppField name="studentId">
                    {(field) => (
                      <field.Input
                        label={<T k="register.member_code" />}
                        placeholder={t("register.example_id")}
                        autoFocus
                      />
                    )}
                  </form.AppField>
                  <form.AppField name="name">
                    {(field) => (
                      <field.Input
                        label={<T k="register.full_name" />}
                        placeholder={t("register.name_placeholder")}
                      />
                    )}
                  </form.AppField>
                  <RegisterSwitch onClick={() => switchTo("sheet")}>
                    <T k="register.from_sheet" />
                  </RegisterSwitch>
                </FieldGroup>
              )
            }
          </form.Subscribe>
          <FieldGroup data-slot="checkbox-group">
            <form.Subscribe selector={(s) => existingIds.has(s.values.studentId.trim())}>
              {(exists) =>
                exists && (
                  <form.AppField name="overwrite">
                    {(field) => <field.Checkbox label={<T k="register.overwrite" />} />}
                  </form.AppField>
                )
              }
            </form.Subscribe>
            <form.AppField name="consent">
              {(field) => <field.Checkbox label={<T k="register.consent" />} />}
            </form.AppField>
          </FieldGroup>
        </FieldSet>
      </form>
    );
  },
});

/** The link that swaps between picking from the Sheet and typing a new member. */
function RegisterSwitch({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto self-start p-0 text-xs"
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
