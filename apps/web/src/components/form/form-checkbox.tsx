import { Checkbox } from "@workspace/ui/components/checkbox";

import { FormBase, type FormControlProps } from "./form-base";
import { useFieldContext, useFieldInvalid } from "./hooks";

export function FormCheckbox({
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
