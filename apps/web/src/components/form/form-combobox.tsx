import { Button } from "@workspace/ui/components/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@workspace/ui/components/combobox";
import { InputGroupAddon } from "@workspace/ui/components/input-group";
import { LoaderIcon } from "lucide-react";
import type { ReactNode } from "react";

import { FormBase, type FormControlProps } from "./form-base";
import { useFieldContext, useFieldInvalid } from "./hooks";

export type ComboboxData = { value: string; label: string; disabled?: boolean };

export function FormCombobox({
  label,
  description,
  fieldClassName,
  data,
  trigger = "button",
  placeholder,
  empty,
  pending = false,
  disabled = false,
  onValueChange,
}: FormControlProps & {
  data: ComboboxData[];
  trigger?: "button" | "input";
  placeholder?: string;
  empty?: ReactNode;
  pending?: boolean;
  disabled?: boolean;
  onValueChange?: (item: ComboboxData | null) => void;
}) {
  const field = useFieldContext<string>();
  const invalid = useFieldInvalid();
  const selected = data.find((item) => item.value === field.state.value) ?? null;
  const off = disabled || pending;
  const loader = pending && (
    <InputGroupAddon align="inline-end">
      <LoaderIcon className="animate-spin" aria-hidden />
    </InputGroupAddon>
  );

  return (
    <FormBase label={label} description={description} className={fieldClassName}>
      <Combobox
        items={data}
        value={selected}
        disabled={off}
        itemToStringLabel={(item: ComboboxData) => item.label}
        isItemEqualToValue={(a: ComboboxData, b: ComboboxData) => a.value === b.value}
        onValueChange={(item: ComboboxData | null) => {
          field.handleChange(item?.value ?? "");
          onValueChange?.(item);
        }}
      >
        {trigger === "input" ? (
          <ComboboxInput
            id={field.name}
            className="w-full"
            placeholder={placeholder}
            disabled={off}
            showTrigger={!pending}
            onBlur={field.handleBlur}
            aria-invalid={invalid || undefined}
            aria-busy={pending || undefined}
          >
            {loader}
          </ComboboxInput>
        ) : (
          <ComboboxTrigger
            id={field.name}
            onBlur={field.handleBlur}
            aria-invalid={invalid || undefined}
            aria-busy={pending || undefined}
            render={<Button variant="outline" className="w-full justify-between font-normal" />}
          >
            <span className="truncate">
              <ComboboxValue placeholder={placeholder} />
            </span>
          </ComboboxTrigger>
        )}
        <ComboboxContent>
          {trigger === "button" && <ComboboxInput showTrigger={false} placeholder={placeholder} />}
          <ComboboxEmpty>{empty}</ComboboxEmpty>
          <ComboboxList>
            {(item: ComboboxData) => (
              <ComboboxItem key={item.value} value={item} disabled={item.disabled}>
                {item.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </FormBase>
  );
}
