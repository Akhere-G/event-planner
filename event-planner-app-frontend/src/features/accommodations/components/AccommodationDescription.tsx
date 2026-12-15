import { useState } from "react";

const PREVIEW_LENGTH = 100;

export default function AccommodationDescription({
  description,
}: {
  description: string;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = description.length > PREVIEW_LENGTH;
  const text =
    isLong && !isExpanded
      ? `${description.slice(0, PREVIEW_LENGTH)}…`
      : description;

  return (
    <p className="text-sm text-text-secondary">
      {text}{" "}
      {isLong && (
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          aria-expanded={isExpanded}
          className="p-0 text-sm font-medium text-brand-primary hover:underline"
        >
          {isExpanded ? "Show less" : "Show more"}
        </button>
      )}
    </p>
  );
}
