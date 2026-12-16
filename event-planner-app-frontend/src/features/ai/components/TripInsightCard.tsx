import type { TripInsight } from "../types";

export default function TripInsightCard({
  insight,
  position,
}: {
  insight: TripInsight;
  position: number;
}) {
  return (
    <li className="grid grid-cols-[28px_minmax(0,1fr)] gap-3.5 py-4">
      <span className="grid size-7 place-items-center rounded-full bg-brand-primary/10 text-sm font-semibold text-brand-primary tabular-nums">
        {position}
      </span>
      <div>
        <h3 className="mt-0.5 text-[15px] font-semibold leading-snug">
          {insight.title}
        </h3>
        <p className="mt-1 max-w-prose text-sm text-text-secondary">
          {insight.content}
        </p>
      </div>
    </li>
  );
}
