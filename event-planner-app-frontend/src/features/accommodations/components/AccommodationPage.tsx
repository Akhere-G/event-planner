import { useEffect, useState } from "react";
import { BedDouble, Plus } from "lucide-react";
import { useGetAccommodationsQuery } from "../accomodationApiSlice";
import AccommodationForm from "./AccommodationForm";
import AccommodationTimelineItem from "./AccommodationTimelineItem";
import { countNights } from "../utils";
import AccommodationTimelineSkeleton from "./AccommodationTimelineSkeleton";
import StateGate from "../../../components/StateGate";
import type { CityBounds } from "../../maps/types";
import type { Trip } from "../../trips/types";
import { useDispatch } from "react-redux";
import { setSelectedAccommodation } from "../../maps/service/mapSlice";
import { usePostHog } from "@posthog/react";
import { canUserEdit } from "../../users/utils";

interface AccommodationPageProps {
  cityBounds: CityBounds;
  trip: Trip;
}

export default function AccommodationPage({
  cityBounds,
  trip,
}: AccommodationPageProps) {
  const { data, isLoading, isError, refetch } = useGetAccommodationsQuery(
    trip.id,
  );
  const dispatch = useDispatch();
  const [showAddForm, setShowAddForm] = useState(false);
  const posthog = usePostHog();
  const editable = canUserEdit(trip.role);

  const accommodations = [...(data?.data ?? [])].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  let nights = 0;
  for (const accommodation of accommodations) {
    nights += countNights(accommodation);
  }

  useEffect(() => {
    posthog?.capture("accommodation_page_viewed", {
      trip_id: trip.id,
    });
  }, [posthog, trip.id]);

  const closeForm = () => {
    setShowAddForm(false);
    dispatch(setSelectedAccommodation(null));
  };

  const isEmpty = accommodations.length === 0 && !showAddForm;
  const openForm = () => setShowAddForm(true);

  return (
    <section aria-label="Hotels" className="flex flex-col gap-2">
      {!isEmpty && !isError && (
        <div className="card section-head">
          <h2>Hotels</h2>
          {!isLoading && accommodations.length > 0 && (
            <span className="text-sm text-text-secondary tabular-nums">
              {nights} {nights === 1 ? "night" : "nights"}
            </span>
          )}
          {editable && !showAddForm && (
            <button
              type="button"
              onClick={openForm}
              className="btn-primary btn-sm ml-auto"
            >
              <Plus size={14} aria-hidden="true" />
              Add hotel
            </button>
          )}
        </div>
      )}
      {showAddForm && (
        <div className="card">
          <AccommodationForm
            tripId={trip.id}
            cityBounds={cityBounds}
            onSuccess={closeForm}
            onCancel={closeForm}
            selectedAccommodation={null}
            tripStart={trip.startDate}
            tripEnd={trip.endDate}
          />
        </div>
      )}
      {!(showAddForm && accommodations.length === 0) && (
        <div className="card">
          <StateGate
            loadingStateProps={{
              isLoading,
              customSkeleton: <AccommodationTimelineSkeleton />,
            }}
            errorStateProps={{
              isError,
              message: "Couldn't load hotels",
              description:
                "Check your connection and try again. Nothing you've added has been lost.",
              onRetry: refetch,
            }}
            emptyStateProps={{
              isEmpty,
              icon: BedDouble,
              message: "No hotels yet",
              description:
                "Add a hotel and it appears here in check-in order, with its address on the map.",
              actions: editable
                ? [
                    {
                      text: "Add hotel",
                      icon: Plus,
                      className: "btn-primary",
                      onClick: openForm,
                    },
                  ]
                : [],
            }}
          >
            {accommodations.length > 0 && (
              <ol className="relative flex flex-col gap-3.5 pl-21 before:absolute before:left-16.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-border">
                {accommodations.map((accommodation) => (
                  <AccommodationTimelineItem
                    key={accommodation.id}
                    trip={trip}
                    accommodation={accommodation}
                  />
                ))}
              </ol>
            )}
          </StateGate>
        </div>
      )}
    </section>
  );
}
