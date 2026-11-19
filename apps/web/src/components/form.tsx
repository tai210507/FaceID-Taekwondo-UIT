import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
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
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { InputGroupAddon } from "@workspace/ui/components/input-group";
import { PasswordInput } from "@workspace/ui/components/password-input";
import { LoaderIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { ServerText } from "@/lib/errors";

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

type FormControlProps = {
  label?: ReactNode;
  description?: ReactNode;
  fieldClassName?: string;
};

type FormInputProps = FormControlProps &
  Omit<ComponentProps<"input">, "id" | "name" | "value" | "onChange" | "onBlur">;

/** Errors wait until the field is touched, so an untouched form does not open in red. */
function useFieldInvalid() {
  const field = useFieldContext<unknown>();
  return field.state.meta.isTouched && !field.state.meta.isValid;
}

/** The label, description and first error around one control. Error messages are message keys from the schema. */
function FormBase({
  label,
  description,
  className,
  controlFirst,
  children,
}: Omit<FormControlProps, "fieldClassName"> & {
  className?: string;
  controlFirst?: boolean;
  children: ReactNode;
}) {
  const field = useFieldContext<unknown>();
  const invalid = useFieldInvalid();
  const error: { message: string } | undefined = field.state.meta.errors[0];

  const labelElement = label && <FieldLabel htmlFor={field.name}>{label}</FieldLabel>;
  const descriptionElement = description && <FieldDescription>{description}</FieldDescription>;
  const errorElement = invalid && error && (
    <FieldError>
      <ServerText message={error.message} />
    </FieldError>
  );

  if (controlFirst) {
    return (
      <Field data-invalid={invalid} orientation="horizontal" className={className}>
        {children}
        <FieldContent>
          {labelElement}
          {descriptionElement}
          {errorElement}
        </FieldContent>
      </Field>
    );
  }

  return (
    <Field data-invalid={invalid} className={className}>
      {labelElement}
      {descriptionElement}
      {children}
      {errorElement}
    </Field>
  );
}

function FormInput({ label, description, fieldClassName, ...props }: FormInputProps) {
  const field = useFieldContext<string>();
  const invalid = useFieldInvalid();

  return (
    <FormBase label={label} description={description} className={fieldClassName}>
      <Input
        id={field.name}
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(e) => field.handleChange(e.target.value)}
        aria-invalid={invalid || undefined}
        {...props}
      />
    </FormBase>
  );
}

function FormPasswordInput({
  label,
  description,
  fieldClassName,
  ...props
}: FormInputProps & Pick<ComponentProps<typeof PasswordInput>, "showLabel" | "hideLabel">) {
  const field = useFieldContext<string>();
  const invalid = useFieldInvalid();

  return (
    <FormBase label={label} description={description} className={fieldClassName}>
      <PasswordInput
        id={field.name}
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(e) => field.handleChange(e.target.value)}
        aria-invalid={invalid || undefined}
        {...props}
      />
    </FormBase>
  );
}

function FormCheckbox({
  label,
  description,
  fieldClassName,
  disabled,
}: FormControlProps & { disabled?: boolean }) {
  const field = useFieldContext<boolean>();
  const invalid = useFieldInvalid();

  return (
    <FormBase label={label} description={description} className={fieldClassName} controlFirst>
      <Checkbox
        id={field.name}
        name={field.name}
        checked={field.state.value}
        disabled={disabled}
        onBlur={field.handleBlur}
        onCheckedChange={(checked) => field.handleChange(checked === true)}
        aria-invalid={invalid || undefined}
      />
    </FormBase>
  );
}

export type ComboboxData = { value: string; label: string; disabled?: boolean };

/** Picks one of `data` by value. The `input` trigger types to filter in place; the `button` trigger searches inside the popup. */
function FormCombobox({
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

/** `useAppForm` gives each field `field.Input`, `field.PasswordInput`, `field.Checkbox` and `field.Combobox`, bound to its value and errors. */
export const { useAppForm, withForm } = createFormHook({
  fieldComponents: {
    Input: FormInput,
    PasswordInput: FormPasswordInput,
    Checkbox: FormCheckbox,
    Combobox: FormCombobox,
  },
  formComponents: {},
  fieldContext,
  formContext,
});
