import type { Trip } from "../../trips/types";
import { useGetTripInsightsQuery } from "../services/aiApiSlice";
import { StateGate } from "../../../components";
import TripInsightCard from "./TripInsightCard";
import { useEffect } from "react";
import { usePostHog } from "@posthog/react";
import { Lightbulb, Sparkles } from "lucide-react";

function TipsSkeleton({ destination }: { destination: string }) {
  return (
    <div className="flex flex-col gap-2 py-4">
      <p
        role="status"
        className="flex items-center gap-2 text-sm text-text-secondary"
      >
        <Sparkles size={14} aria-hidden="true" />
        Writing tips for {destination}…
      </p>
      <ol aria-hidden="true" className="divide-y divide-surface-border">
        {[0, 1, 2].map((row) => (
          <li key={row} className="grid grid-cols-[28px_1fr] gap-3.5 py-4">
            <span className="skeleton size-7 rounded-full" />
            <div className="flex flex-col gap-2 pt-1">
              <span className="skeleton h-4 w-5/12" />
              <span className="skeleton h-3 w-11/12" />
              <span className="skeleton h-3 w-8/12" />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function TripInsights({ trip }: { trip: Trip }) {
  const { data, isFetching, isError, refetch } = useGetTripInsightsQuery({
    tripId: trip.id,
  });
  const posthog = usePostHog();
  const insights = data?.data ?? [];

  useEffect(() => {
    posthog?.capture("insights_page_viewed", {
      trip_id: trip.id,
    });
  }, [posthog, trip.id]);

  return (
    <section className="flex flex-col gap-2" aria-label="Tips">
      {!isError && (isFetching || insights.length > 0) && (
        <div className="card section-head">
          <h2>Tips for {trip.destination}</h2>
          {!isFetching && (
            <span className="text-sm text-text-secondary tabular-nums">
              {insights.length} tips
            </span>
          )}
        </div>
      )}
      <div className="card py-0">
        <StateGate
          loadingStateProps={{
            isLoading: isFetching,
            customSkeleton: <TipsSkeleton destination={trip.destination} />,
          }}
          errorStateProps={{
            isError,
            message: "Couldn't load tips",
            description:
              "Something went wrong reaching the server. Try again in a moment.",
            onRetry: refetch,
          }}
          emptyStateProps={{
            isEmpty: insights.length === 0,
            icon: Lightbulb,
            message: "No tips this time",
            description: `We couldn't write tips for ${trip.destination} just now. They're based on your destination and dates, so trying again usually works.`,
            actions: [{ text: "Try again", onClick: refetch }],
          }}
        >
          <ol className="divide-y divide-surface-border">
            {insights.map((insight, index) => (
              <TripInsightCard
                key={insight.title}
                insight={insight}
                position={index + 1}
              />
            ))}
          </ol>
        </StateGate>
      </div>
    </section>
  );
}
