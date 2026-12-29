import { Hint } from '@/lib/hints';

interface HintPanelProps {
  /** null means a wrong number has to be fixed before a hint can help. */
  hint: Hint | null;
  revealed: boolean;
  onReveal: () => void;
  onClose: () => void;
}

export default function HintPanel({ hint, revealed, onReveal, onClose }: HintPanelProps) {
  return (
    <div
      role="status"
      className="mt-4 w-full max-w-[min(90vw,28rem)] rounded-lg border border-border bg-card text-card-foreground p-4 text-sm"
    >
      {hint ? (
        <ol className="space-y-3">
          {hint.steps.map((step, i) => (
            <li key={i}>
              <p className="font-semibold">
                {hint.steps.length > 1 && `${i + 1}. `}
                {step.strategy}
              </p>
              <p className="text-muted-foreground">{step.description}</p>
              {revealed && <p className="mt-1">{step.detail}</p>}
            </li>
          ))}
        </ol>
      ) : (
        <p>A number on the board is wrong. Fix the cells marked in red, then ask for a hint.</p>
      )}
      {hint && hint.steps.length > 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Cells see each other when they share a row, column, or box.
          {revealed && ' r1c4 means row 1, column 4.'}
        </p>
      )}
      <div className="mt-3 flex justify-end gap-2">
        {hint && !revealed && (
          <button
            onClick={onReveal}
            className="px-3 py-1.5 rounded-md font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Show me where
          </button>
        )}
        <button
          onClick={onClose}
          className="px-3 py-1.5 rounded-md font-medium bg-secondary text-secondary-foreground hover:opacity-80 transition-opacity"
        >
          Close
        </button>
      </div>
    </div>
  );
}
