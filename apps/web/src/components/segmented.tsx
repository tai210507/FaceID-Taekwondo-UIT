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
    <div className="flex w-fit border" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className="h-7 px-2.5 text-xs whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring aria-pressed:bg-muted aria-pressed:text-foreground"
        >
          {option.label}
          {option.count !== undefined && <span className="ml-1 tabular-nums">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
