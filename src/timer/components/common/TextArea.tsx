import { forwardRef } from "react";
import { cn } from "../../utils/cn";

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ label, error, className, ...props }, ref) => (
    <label className="flex flex-col gap-1.5 text-sm">
      {label && (
        <span className="text-muted-foreground font-medium">{label}</span>
      )}
      <textarea
        ref={ref}
        className={cn(
          "min-h-[80px] rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-accent focus:ring-1 focus:ring-accent/30",
          error && "border-danger focus:border-danger focus:ring-danger/30",
          className,
        )}
        {...props}
      />
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  ),
);

TextArea.displayName = "TextArea";
