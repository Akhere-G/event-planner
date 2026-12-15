import { useSelector } from "react-redux";
import { canUserEdit } from "../../users/utils";
import DayCard from "./DayCard";
import type { RootState } from "../../../store";
import { StateGate } from "../../../components";
import useTripEvents from "../hooks/useTripEvents";

export default function DayList({
  role,
  tripId,
}: {
  role: string;
  tripId: number;
}) {
  const { days } = useSelector((state: RootState) => state.map);
  const { isLoading, isError } = useTripEvents(tripId);

  return (
    <StateGate
      loadingStateProps={{ isLoading }}
      errorStateProps={{ isError, showReload: true }}
    >
      <div className="card p-0 divide-y divide-surface-border">
        {days.map((day) => (
          <DayCard key={day.date} day={day} canEdit={canUserEdit(role)} />
        ))}
      </div>
    </StateGate>
  );
}
