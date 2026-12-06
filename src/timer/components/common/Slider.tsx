interface SliderProps {
  label?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}

export function Slider({ label, min, max, step = 1, value, onChange }: SliderProps) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      {label && (
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground font-medium">{label}</span>
          <span className="text-muted-foreground text-xs">{value.toFixed(step < 1 ? 1 : 0)}</span>
        </div>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-muted accent-accent outline-none"
      />
    </label>
  );
}
