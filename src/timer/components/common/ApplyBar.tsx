import { Button } from "./Button";

interface ApplyBarProps {
  hasChanges: boolean;
  onApply: () => void;
  onRevert?: () => void;
}

export function ApplyBar({ hasChanges, onApply, onRevert }: ApplyBarProps) {
  return (
    <div className="sticky bottom-0 flex items-center gap-2 border-t border-border bg-surface/95 p-3 backdrop-blur">
      <Button
        variant="primary"
        size="sm"
        className="flex-1"
        disabled={!hasChanges}
        onClick={onApply}
      >
        Apply
      </Button>
      {onRevert && (
        <Button
          variant="ghost"
          size="sm"
          disabled={!hasChanges}
          onClick={onRevert}
        >
          Reset
        </Button>
      )}
    </div>
  );
}
