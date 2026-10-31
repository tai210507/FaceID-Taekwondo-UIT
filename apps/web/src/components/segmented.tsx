import { ToggleGroup, ToggleGroupItem } from "@tku-face-id/ui/components/toggle-group";

/** A row of mutually exclusive toggle buttons, each with an optional count. */
export function Segmented<Id extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: Id; label: string; count?: number }[];
  value: Id;
  onChange: (id: Id) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      size="sm"
      spacing={0}
      value={[value]}
      // Pressing the active option again would clear the group; one option always stays chosen.
      onValueChange={(next) => next[0] && onChange(next[0] as Id)}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.id}
          value={option.id}
          className="text-xs text-muted-foreground data-pressed:bg-muted data-pressed:text-foreground"
        >
          {option.label}
          {option.count !== undefined && <span className="tabular-nums">{option.count}</span>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
