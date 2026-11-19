import { Input } from "@workspace/ui/components/input";
import { PasswordInput } from "@workspace/ui/components/password-input";
import type { ComponentProps } from "react";

import { FormBase, type FormControlProps } from "./form-base";
import { useFieldContext, useFieldInvalid } from "./hooks";

type FormInputProps = FormControlProps &
  Omit<ComponentProps<"input">, "id" | "name" | "value" | "onChange" | "onBlur">;

export function FormInput({ label, description, fieldClassName, ...props }: FormInputProps) {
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

export function FormPasswordInput({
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
