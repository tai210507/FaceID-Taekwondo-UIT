import { createFormHook, createFormHookContexts, useSelector } from "@tanstack/react-form";

import { FormCheckbox } from "./form-checkbox";
import { FormCombobox } from "./form-combobox";
import { FormInput, FormPasswordInput } from "./form-input";

export const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

export function useFieldInvalid() {
  const field = useFieldContext<unknown>();
  const submitted = useSelector(field.form.store, (s) => s.submissionAttempts > 0);
  return submitted && !field.state.meta.isValid;
}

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
