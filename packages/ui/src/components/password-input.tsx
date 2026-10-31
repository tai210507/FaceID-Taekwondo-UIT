"use client";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@tku-face-id/ui/components/input-group";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import * as React from "react";

/** A password field with a show/hide toggle that works in every browser, not only in Edge's native reveal. */
function PasswordInput({
  className,
  showLabel = "Hiện mật khẩu",
  hideLabel = "Ẩn mật khẩu",
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { showLabel?: string; hideLabel?: string }) {
  const [visible, setVisible] = React.useState(false);
  return (
    <InputGroup className={className} data-disabled={props.disabled || undefined}>
      <InputGroupInput type={visible ? "text" : "password"} {...props} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          disabled={props.disabled}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

export { PasswordInput };
