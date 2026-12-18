import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group";
import type { ReactNode } from "react";

/** A row of mutually exclusive toggle buttons, each with an optional count. */
export function Segmented<Id extends string>({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly { id: Id; label: ReactNode; count?: number }[];
  value: Id;
  disabled?: boolean;
  onChange: (id: Id) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      disabled={disabled}
      size="sm"
      spacing={0}
      value={[value]}
      className="outline-shadow bg-popover p-1 border"
      onValueChange={(next) => next[0] && onChange(next[0] as Id)}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.id}
          value={option.id}
          className="text-xs text-muted-foreground h-6 data-pressed:bg-primary data-pressed:text-primary-foreground"
        >
          {option.label}
          {option.count !== undefined && <span className="tabular-nums">{option.count}</span>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
