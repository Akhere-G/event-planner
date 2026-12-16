import { useSearchParams } from "react-router";
import {
  Accordion,
  SegmentedControl,
  type SegmentedOption,
} from "../../../components";
import { TripCalendar } from "../../calendar/components";
import { DayList, EventViewToggle } from "../../events/components";
import WishlistPanel from "../../wishlist/components/WishlistPanel";
import type { Trip } from "../types";
import { useEffect } from "react";
import { usePostHog } from "@posthog/react";
import { CalendarDays, List } from "lucide-react";

type ActivityView = "list" | "calendar";

const viewOptions: SegmentedOption<ActivityView>[] = [
  { value: "list", label: "List", icon: <List size={16} /> },
  { value: "calendar", label: "Calendar", icon: <CalendarDays size={16} /> },
];

export default function TripActivities({ trip }: { trip: Trip }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activityView: ActivityView =
    searchParams.get("activityView") === "calendar" ? "calendar" : "list";

  const posthog = usePostHog();

  useEffect(() => {
    posthog?.capture("activities_page_viewed", {
      trip_id: trip.id,
      view: activityView,
    });
  }, [posthog, trip.id, activityView]);

  const setActivityView = (view: ActivityView) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("activityView", view);
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-0">
        <Accordion
          defaultIsOpen={false}
          headerStyles="hover:no-underline"
          TitleComponent={() => (
            <h2 className="text-lg font-semibold text-text-primary">
              Wishlists
            </h2>
          )}
          ContentComponent={() => (
            <div className="px-4">
              <WishlistPanel
                tripId={trip.id}
                role={trip.role}
                startDate={trip.startDate}
                endDate={trip.endDate}
                latitude={trip.latitude}
                longitude={trip.longitude}
              />
            </div>
          )}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          label="Activities view"
          options={viewOptions}
          value={activityView}
          onChange={setActivityView}
        />
        <EventViewToggle />
      </div>

      {activityView === "list" ? (
        <DayList role={trip.role} tripId={trip.id} />
      ) : (
        <TripCalendar trip={trip} />
      )}
    </div>
  );
}
