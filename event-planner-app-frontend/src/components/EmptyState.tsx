import type { LucideIcon } from "lucide-react";
import StateMessage from "./StateMessage";

interface ActionProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  text: string;
  icon?: LucideIcon;
}

export interface EmptyStateProps {
  message?: string;
  description?: string;
  icon?: LucideIcon;
  height?: number;
  actions?: ActionProps[];
}

export default function EmptyState({
  message = "Nothing here yet",
  description,
  icon,
  height,
  actions,
}: EmptyStateProps) {
  return (
    <div style={{ height: height ? height + "px" : "auto" }}>
      <StateMessage title={message} description={description} icon={icon}>
        {actions?.map(({ text, icon: ActionIcon, className, ...button }) => (
          <button
            key={text}
            type="button"
            className={`btn-sm ${className ?? "btn-secondary"}`}
            {...button}
          >
            {ActionIcon && <ActionIcon size={14} aria-hidden="true" />}
            {text}
          </button>
        ))}
      </StateMessage>
    </div>
  );
}
