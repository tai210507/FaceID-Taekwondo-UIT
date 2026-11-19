import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field";
import type { ReactNode } from "react";

import { ServerText } from "@/lib/errors";
import { useFieldContext, useFieldInvalid } from "./hooks";

export type FormControlProps = {
  label?: ReactNode;
  description?: ReactNode;
  fieldClassName?: string;
};

export function FormBase({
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
