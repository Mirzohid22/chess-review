/** A row of options of which one is chosen. */
export default function Segments<T extends string | number>({
  label, options, value, onChange,
}: {
  label: string;
  /** `color` is for the option while it is chosen. */
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-surface p-1">
      {options.map((option) => (
        <button
          key={option.value}
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          className={`min-h-[2.5rem] flex-1 rounded-lg px-1 text-sm font-bold transition ${
            value !== option.value
              ? "text-muted hover:text-ink"
              : option.color
                ? `${option.color} text-white`
                : "bg-raised text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
