import { AlertCircle, RefreshCw } from "lucide-react";
import StateMessage from "./StateMessage";

export interface ErrorStateProps {
  message?: string;
  description?: string;
  showReload?: boolean;
  onRetry?: () => void;
}

export default function ErrorState({
  message = "Something went wrong",
  description,
  showReload,
  onRetry,
}: ErrorStateProps) {
  const retry = onRetry ?? (showReload ? () => window.location.reload() : null);

  return (
    <StateMessage
      role="alert"
      tone="error"
      icon={AlertCircle}
      title={message}
      description={description}
    >
      {retry && (
        <button type="button" className="btn-secondary btn-sm" onClick={retry}>
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </button>
      )}
    </StateMessage>
  );
}
