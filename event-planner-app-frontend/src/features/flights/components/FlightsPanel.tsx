import { Fragment, useEffect, useMemo, useState } from "react";
import { Plane, Search } from "lucide-react";
import { StateGate } from "../../../components";
import type { Trip } from "../../trips/types";
import { canUserEdit } from "../../users/utils";
import { useGetFlightsQuery } from "../flightApiSlice";
import type { Flight } from "../types";
import {
  flightCardId,
  groupFlightsIntoJourneys,
  savedJourneyDateLabel,
} from "../utils";
import FlightSearchSection from "./FlightSearchSection";
import FlightsSkeleton from "./FlightsSkeleton";
import SavedJourneyCard from "./SavedJourneyCard";

const HIGHLIGHT_DURATION_MS = 3000;

const countLabel = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export default function FlightsPanel({ trip }: { trip: Trip }) {
  const { data, isLoading, isError, refetch } = useGetFlightsQuery(trip.id);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const canEdit = canUserEdit(trip.role);
  const flights = useMemo(() => data?.data ?? [], [data]);
  const journeys = useMemo(() => groupFlightsIntoJourneys(flights), [flights]);
  const [scrollTargetId, setScrollTargetId] = useState<number | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<number[]>([]);

  const handleSaved = (saved: Flight[]) => {
    if (saved.length === 0) return;
    setScrollTargetId(saved[0].id);
    setHighlightedIds(saved.map((flight) => flight.id));
  };

  useEffect(() => {
    if (scrollTargetId === null) return;
    if (!flights.some((flight) => flight.id === scrollTargetId)) return;

    const frame = requestAnimationFrame(() => {
      document
        .getElementById(flightCardId(scrollTargetId))
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      setScrollTargetId(null);
    });

    return () => cancelAnimationFrame(frame);
  }, [flights, scrollTargetId]);

  useEffect(() => {
    if (highlightedIds.length === 0) return;

    const timer = setTimeout(
      () => setHighlightedIds([]),
      HIGHLIGHT_DURATION_MS,
    );
    return () => clearTimeout(timer);
  }, [highlightedIds]);

  const openSearch = () => setIsSearchOpen(true);
  const isEmpty = flights.length === 0;
  const searchButton = canEdit && !isSearchOpen && (
    <button type="button" onClick={openSearch} className="btn-primary btn-sm">
      <Search size={14} aria-hidden="true" />
      Search flights
    </button>
  );

  return (
    <section aria-label="Flights" className="flex flex-col gap-2 pb-4">
      {!isEmpty && !isError && (
        <div className="card section-head">
          <h2>Flights</h2>
          {!isLoading && (
            <span className="text-sm text-text-secondary tabular-nums">
              {countLabel(journeys.length, "journey")} ·{" "}
              {countLabel(flights.length, "flight")}
            </span>
          )}
          <div className="ml-auto">{searchButton}</div>
        </div>
      )}
      {canEdit && isSearchOpen && (
        <FlightSearchSection
          trip={trip}
          onClose={() => setIsSearchOpen(false)}
          onSaved={handleSaved}
        />
      )}
      {!(isEmpty && isSearchOpen) && (
        <div className="card py-2">
          <StateGate
            loadingStateProps={{
              isLoading,
              customSkeleton: <FlightsSkeleton />,
            }}
            errorStateProps={{
              isError,
              message: "Couldn't load flights",
              description:
                "Check your connection and try again. Your saved flights are safe.",
              onRetry: refetch,
            }}
            emptyStateProps={{
              isEmpty: isEmpty && !isSearchOpen,
              icon: Plane,
              message: "No flights yet",
              description:
                "Search by route or flight number and save the flights you're taking. They'll show here and on each day's timeline.",
              actions: canEdit
                ? [
                    {
                      text: "Search flights",
                      icon: Search,
                      className: "btn-primary",
                      onClick: openSearch,
                    },
                  ]
                : [],
            }}
          >
            {journeys.length > 0 && (
              <ol className="flex flex-col">
                {journeys.map((journey) => (
                  <Fragment key={journey[0].id}>
                    <li className="pt-2 text-[13px] font-semibold text-text-secondary not-first:mt-2 not-first:border-t not-first:border-surface-border not-first:pt-4">
                      {savedJourneyDateLabel(journey)}
                    </li>
                    <SavedJourneyCard
                      trip={trip}
                      journey={journey}
                      canEdit={canEdit}
                      isHighlighted={journey.some((flight) =>
                        highlightedIds.includes(flight.id),
                      )}
                    />
                  </Fragment>
                ))}
              </ol>
            )}
          </StateGate>
        </div>
      )}
    </section>
  );
}
