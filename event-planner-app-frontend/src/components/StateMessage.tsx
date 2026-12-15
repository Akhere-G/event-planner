import type { LucideIcon } from "lucide-react";
import type React from "react";

export interface StateMessageProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  tone?: "neutral" | "error";
  role?: "alert" | "status";
  children?: React.ReactNode;
}

const iconTones = {
  neutral: "bg-surface-muted text-text-secondary",
  error: "bg-error/10 text-error",
};

export default function StateMessage({
  title,
  description,
  icon: Icon,
  tone = "neutral",
  role,
  children,
}: StateMessageProps) {
  return (
    <div
      role={role}
      className="flex max-w-prose flex-col items-start gap-1.5 py-7"
    >
      {Icon && (
        <span
          className={`mb-1.5 grid size-9 place-items-center rounded-lg ${iconTones[tone]}`}
        >
          <Icon size={18} aria-hidden="true" />
        </span>
      )}
      <h2 className="text-base font-semibold">{title}</h2>
      {description && (
        <p className="text-sm text-text-secondary">{description}</p>
      )}
      {children && (
        <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>
      )}
    </div>
  );
}
