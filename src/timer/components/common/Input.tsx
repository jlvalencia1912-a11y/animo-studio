import { cn } from "../../utils/cn";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, className, ...props }: InputProps) {
  const Wrapper = label ? "label" : "div";
  return (
    <Wrapper className={cn("flex min-w-0 flex-col gap-1.5 text-sm", className)}>
      {label && (
        <span className="text-muted-foreground font-medium">{label}</span>
      )}
      <input
        className={cn(
          "h-9 min-w-0 rounded-lg border border-border bg-surface px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-accent focus:ring-1 focus:ring-accent/30",
          error && "border-danger focus:border-danger focus:ring-danger/30",
        )}
        {...props}
      />
      {error && <span className="text-xs text-danger">{error}</span>}
    </Wrapper>
  );
}
