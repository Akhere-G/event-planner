import {
  Copy,
  Edit,
  ExternalLink,
  Eye,
  MapPin,
  MoreVertical,
  Route,
  Trash,
} from "lucide-react";
import { format } from "date-fns";
import { type Event } from "../types";
import { canUserEdit } from "../../users/utils";
import { useEffect, useState } from "react";
import {
  ConfirmModal,
  EditableSelect,
  EditableText,
  PlaceImage,
  StateGate,
} from "../../../components";
import { eventCategories } from "../constants";
import { selectIsCompactView } from "../service/eventViewSlice";

import { useParams } from "react-router";
import { useUpdateEvent } from "../../trips/hooks";
import { useGetTripQuery } from "../../trips/services/tripsApiSlice";
import { toast } from "sonner";
import EditEventDatesModal from "./EditEventDatesModal";
import { useDispatch, useSelector } from "react-redux";
import {
  setIsMapView,
  setRoutes,
  setSelectedEvent,
} from "../../maps/service/mapSlice";
import { usePostHog } from "@posthog/react";
import EditEventModal from "./EditEventModal";
import { ExpenseChip } from "../../expenses/components";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";

export default function EventCard({
  event,
  next,
  onDelete = () => {},
  onEdit = () => {},
}: {
  event: Event;
  next?: Event;
  onDelete?: () => void;
  onEdit?: () => void;
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [eventData, setEventData] = useState(event);
  const start = new Date(eventData.startAt);
  const end = new Date(eventData.endAt);

  const tripId = Number(useParams()?.tripId);
  const { data, isLoading, isError } = useGetTripQuery(Number(tripId));

  const trip = data?.data;

  const { handleDelete, handleEdit } = useUpdateEvent({
    tripId,
    onEdit,
    onDelete,
  });

  const dispatch = useDispatch();
  const posthog = usePostHog();
  const isCompact = useSelector(selectIsCompactView);

  const updateEventData = async (newData: Partial<Event>) => {
    const oldData = eventData;
    try {
      setEventData((prev) => ({ ...prev, ...newData }));
      await handleEdit(event.id, newData);
    } catch (err) {
      setEventData(oldData);
      throw err;
    }
  };

  useEffect(() => {
    setEventData(event);
  }, [event]);

  const handleView = () => {
    dispatch(setSelectedEvent(event));
    dispatch(setIsMapView(true));
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(eventData.address);
    toast.info("Copied!");
  };

  const handleOpenInMaps = () => {
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.name)},${encodeURIComponent(event.address)}`,
      "_blank",
    );
  };

  const handleDirections = (to: Event) => {
    // The route modal lets the user switch travel mode, so start on walking.
    dispatch(setRoutes([{ from: event, to, mode: "WALKING" }]));
    posthog?.capture("route_directions_viewed", { trip_id: tripId });
  };

  if (!trip) return null;
  const canEdit = canUserEdit(trip.role);
  const timeClassNames = "tabular-nums hover:text-brand-primary p-0";
  const startTime = format(start, "HH:mm");
  const endTime = format(end, "HH:mm");

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${eventData.name} options`}
        className="btn-menu p-1.5 text-text-secondary"
      >
        <MoreVertical size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem
          onClick={handleView}
          className="flex gap-2 items-center"
        >
          <Eye size={16} />
          View
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={handleCopyAddress}
          className="flex gap-2 items-center"
        >
          <Copy size={16} />
          Copy address
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={handleOpenInMaps}
          className="flex gap-2 items-center"
        >
          <ExternalLink size={16} />
          Open in Maps
        </DropdownMenuItem>
        {next && (
          <DropdownMenuItem
            onClick={() => handleDirections(next)}
            className="flex gap-2 items-center"
          >
            <Route size={16} />
            Directions to {next.name}
          </DropdownMenuItem>
        )}
        {canEdit && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setIsEditing(true)}
              className="flex gap-2 items-center text-text-primary"
            >
              <Edit size={16} />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => setIsModalOpen(true)}
              className="flex gap-2 items-center text-error"
            >
              <Trash size={16} />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const category = (
    <EditableSelect
      selectedValue={eventData.category}
      canEdit={canEdit}
      defaultElement={
        <span className="flex items-center gap-1.5 text-sm text-text-secondary capitalize whitespace-nowrap">
          <span aria-hidden className="size-2 rounded-full bg-text-secondary" />
          {eventData.category}
        </span>
      }
      setValue={(category) => {
        void updateEventData({ category });
      }}
      options={eventCategories}
      selectClassName="flex flex-col items-stretch text-center!"
    />
  );

  return (
    <StateGate loadingStateProps={{ isLoading }} errorStateProps={{ isError }}>
      <div
        data-testid="event-card"
        className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5"
      >
        <div
          className={`relative flex flex-col items-end text-right ${isCompact ? "pt-2.5" : "pt-3"}`}
        >
          {/* The dot sits on the timeline drawn by EventList. */}
          <span
            aria-hidden
            className={`absolute -right-[15px] size-2.5 rounded-full border-2 border-brand-primary bg-surface ${isCompact ? "top-4" : "top-4.5"}`}
          />
          {canEdit ? (
            <>
              <button
                onClick={() => setIsDateModalOpen(true)}
                className={`${timeClassNames} text-sm font-semibold text-text-primary`}
                title="Change event times"
              >
                {startTime}
              </button>
              {!isCompact && (
                <button
                  onClick={() => setIsDateModalOpen(true)}
                  className={`${timeClassNames} text-xs font-normal text-text-secondary`}
                  title="Change event times"
                >
                  {endTime}
                </button>
              )}
            </>
          ) : (
            <>
              <span className="tabular-nums text-sm font-semibold text-text-primary">
                {startTime}
              </span>
              {!isCompact && (
                <span className="tabular-nums text-xs text-text-secondary">
                  {endTime}
                </span>
              )}
            </>
          )}
        </div>

        {isCompact ? (
          <div className="flex items-center gap-3 py-1.5 min-w-0">
            <PlaceImage
              src={eventData.imageUrl}
              className="size-8 shrink-0 rounded-md"
            />
            <h3 className="min-w-0 flex-1 truncate font-medium text-text-primary">
              <EditableText
                value={eventData.name}
                canEdit={canEdit}
                setValue={(name) => {
                  void updateEventData({ name });
                }}
              />
            </h3>
            {category}
            {menu}
          </div>
        ) : (
          <div className="mb-1 grid rounded-md bg-surface grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-3 p-3">
            <div className="flex flex-col gap-1 min-w-0">
              <h3 className="font-semibold text-text-primary">
                <EditableText
                  value={eventData.name}
                  canEdit={canEdit}
                  setValue={(name) => {
                    void updateEventData({ name });
                  }}
                />
              </h3>
              <div className="flex items-center gap-1.5 text-sm text-text-secondary min-w-0">
                <MapPin size={14} className="shrink-0" />
                <span className="truncate">{eventData.address}</span>
              </div>
              <div>
                <EditableText
                  value={eventData?.description ?? ""}
                  canEdit={canEdit}
                  textClassNames="text-sm text-text-secondary"
                  inputClassNames="text-sm"
                  setValue={(description) => {
                    void updateEventData({ description });
                  }}
                  emptyText="Add notes"
                />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                {category}
                <ExpenseChip
                  trip={trip}
                  expense={event.expense}
                  prefill={{
                    eventId: event.id,
                    description: eventData.name,
                    spentOn: format(start, "yyyy-MM-dd"),
                  }}
                />
              </div>
            </div>
            <PlaceImage
              src={eventData.imageUrl}
              className="col-span-2 row-start-2 h-32 w-full rounded-md sm:col-span-1 sm:row-start-auto sm:h-24 sm:w-33"
            />
            <div className="col-start-2 row-start-1 sm:col-start-3">{menu}</div>
          </div>
        )}

        {isModalOpen && (
          <ConfirmModal
            title={`Delete '${eventData.name}'`}
            open={isModalOpen}
            onOpenChange={setIsModalOpen}
            confirmAction={() => handleDelete(eventData.id)}
          />
        )}

        {isDateModalOpen && (
          <EditEventDatesModal
            event={event}
            tripStartDate={trip.startDate}
            tripEndDate={trip.endDate}
            open={isDateModalOpen}
            onOpenChange={setIsDateModalOpen}
            onSave={async (startAt, endAt) => {
              await updateEventData({ startAt, endAt });
            }}
          />
        )}
        {isEditing && (
          <EditEventModal
            event={event}
            open={isEditing}
            onOpenChange={setIsEditing}
            onSave={async (updatedEvent) => {
              await updateEventData(updatedEvent);
            }}
          />
        )}
      </div>
    </StateGate>
  );
}
