import { canUserEdit, isAdmin } from "../../users/utils";
import type { Trip } from "../types";
import TripSummary from "./TripSummary";
import { EditTripDrawer, TripInsights } from "../../ai/components";
import TripActivities from "./TripActivities";
import AccommodationPage from "../../accommodations/components/AccommodationPage";
import { getCityBounds } from "../../maps/utils";
import { useSearchParams } from "react-router";
import { PackingPage } from "../../packing/components";
import FlightsPanel from "../../flights/components/FlightsPanel";
import { useTripRealtime } from "../../realtime";
import { BudgetPage } from "../../expenses/components";
import { ProposalsHost, TaskProgressCards } from "../../aiTasks/components";

type TabOption =
  | "activities"
  | "tips"
  | "accommodation"
  | "flights"
  | "packing"
  | "budget";

const tabs: { name: string; tab: TabOption }[] = [
  { name: "Activities", tab: "activities" },
  { name: "Tips", tab: "tips" },
  { name: "Hotels", tab: "accommodation" },
  { name: "Flights", tab: "flights" },
  { name: "Budget", tab: "budget" },
  { name: "Packing", tab: "packing" },
];

export default function TripDetails(trip: Trip) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("activeTab") ?? "activities";

  useTripRealtime(trip.id);

  function setActiveTab(tab: TabOption) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("activeTab", tab);

      return next;
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <TripSummary
        isSummary={true}
        trip={trip}
        showActions={isAdmin(trip.role)}
        actions={
          canUserEdit(trip.role) && (
            <div>
              <EditTripDrawer trip={trip} />
            </div>
          )
        }
      />
      <TaskProgressCards tripId={trip.id} />
      {canUserEdit(trip.role) && <ProposalsHost tripId={trip.id} />}
      <div>
        <div className="tabs mb-4  overflow-y-visible overflow-x-scroll border-none">
          {tabs.map((tab, index) => {
            const isActive = activeTab === tab.tab;
            const isFirst = index === 0;
            const isLast = index === tabs.length - 1;
            return (
              <button
                key={tab.name}
                type="button"
                className={`w-18.75 bg-surface border-b-4! border-solid!  ${isActive ? "border-b-brand-secondary font-bold" : ""}
                ${isFirst ? "rounded-l-md" : ""}
                ${isLast ? "rounded-r-md" : ""}`}
                onClick={() => setActiveTab(tab.tab)}
                aria-pressed={isActive}
              >
                {tab.name}
              </button>
            );
          })}
        </div>

        <div className="w-full">
          {activeTab === "activities" && <TripActivities trip={trip} />}
          {activeTab === "tips" && <TripInsights trip={trip} />}
          {activeTab === "accommodation" && (
            <AccommodationPage trip={trip} cityBounds={getCityBounds(trip)} />
          )}
          {activeTab === "packing" && <PackingPage trip={trip} />}
          {activeTab === "flights" && <FlightsPanel trip={trip} />}
          {activeTab === "budget" && <BudgetPage trip={trip} />}
        </div>
      </div>
    </div>
  );
}
