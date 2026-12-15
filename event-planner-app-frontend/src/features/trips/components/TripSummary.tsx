import {
  Calendar,
  FileText,
  Globe,
  MoreVertical,
  Pencil,
  SquareArrowRightExit,
  Trash,
  UserCog,
} from "lucide-react";
import type { Trip } from "../types";
import type { Flight } from "../../flights/types";
import { formatDateRange } from "../../../utils/dateFormattors";
import { UserAvatarList } from "../../users/components";
import { useSelector } from "react-redux";
import { isAdmin } from "../../users/utils";
import {
  useGetUsersQuery,
  useRemoveUserMutation,
} from "../../users/usersApiSlice";
import { isFetchBaseQueryError } from "../../api/utils";
import { toast } from "sonner";
import type { RootState } from "../../../store";
import { ConfirmModal, PlaceImage, UnsplashCredit } from "../../../components";
import { useState, type ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import DeleteTripModal from "../../modal/components/DeleteTripModal";
import EditTripModal from "../../modal/components/EditTripModal";
import ViewUsersModal from "../../modal/components/ViewUsersModal";
import { usePostHog } from "@posthog/react";
import useLoadAnonTrip from "../hooks/useLoadAnonTrip";
import { useLazyGetFlightsQuery } from "../../flights/flightApiSlice";
import RegisterModal from "../../modal/components/RegisterModal";
import useTripEvents from "../../events/hooks/useTripEvents";
import type { User } from "../../users/types";
import PublishTemplateModal from "../../templates/components/PublishTemplateModal";
import { selectIsDemo } from "../../auth/services/authSlice";
import { TripSyncMenuItem } from "../../googleCalendar/components";

type ModalType = "edit" | "delete" | "users" | "register" | "publish" | null;

interface TripSummaryProps {
  trip: Trip;
  showActions?: boolean;
  hideTitle?: boolean;
  isSummary?: boolean;
  /** Controls shown under the description, such as the AI edit button. */
  actions?: ReactNode;
}
export default function TripSummary({
  trip,
  showActions,
  hideTitle,
  isSummary,
  actions,
}: TripSummaryProps) {
  const [modalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState<ModalType>(null);
  const { name, description, startDate, endDate } = trip;
  const { data } = useGetUsersQuery(trip.id);
  const userMemberships: User[] = data?.data.users ?? [];
  const [removeUser, { isLoading: isRemoveLoading }] = useRemoveUserMutation();
  const { userId } = useSelector((state: RootState) => state.auth);
  const isDemo = useSelector(selectIsDemo);

  const posthog = usePostHog();
  const [fetchFlights] = useLazyGetFlightsQuery();
  const { events } = useTripEvents(trip.id);

  const { anonTrip } = useLoadAnonTrip();
  function openUsersView() {
    setModalType(anonTrip ? "register" : "users");
  }

  const handleEdit = () => {
    setModalType("edit");
  };

  const handleDelete = () => {
    setModalType("delete");
  };

  const handleCloseModal = () => {
    setModalType(null);
  };

  const handleLeave = async () => {
    try {
      await removeUser({ tripId: trip.id, userId: userId! }).unwrap();
      posthog?.capture("user_left_trip", { trip_id: trip.id, role: trip.role });
    } catch (err) {
      if (isFetchBaseQueryError(err)) {
        toast.error((err.data as { message: string }).message);
      }
    }
  };

  const Heading = isSummary ? "h1" : "h2";

  return (
    <div className="relative">
      <div
        className={`${isSummary ? "card" : ""} grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]`}
      >
        {trip.backgroundImageUrl && (
          <div className="relative order-first self-start sm:order-none sm:col-start-2 sm:row-start-1">
            <PlaceImage
              src={trip.backgroundImageUrl}
              className="h-40 w-full rounded-md sm:h-32 sm:w-52"
            />
            <UnsplashCredit
              image={trip}
              className="absolute bottom-1.5 right-1.5"
            />
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-start gap-2">
            {!hideTitle && (
              <Heading className="text-2xl font-semibold tracking-tight text-text-primary">
                {name}
              </Heading>
            )}
            {isSummary && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Trip options"
                  className="btn-menu ml-auto p-2 text-text-secondary"
                >
                  <MoreVertical size={18} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    disabled={isRemoveLoading}
                    onClick={async () => {
                      const { exportToCalendar } = await import("../utils");
                      let flights: Flight[] = [];
                      try {
                        flights = (await fetchFlights(trip.id).unwrap()).data;
                      } catch {
                        toast.error(
                          "Could not load flights; exporting without them.",
                        );
                      }
                      exportToCalendar(
                        trip.name,
                        events,
                        userMemberships,
                        flights,
                      );
                      posthog?.capture("export_to_calendar", {
                        trip_id: trip.id,
                      });
                    }}
                    className="flex gap-2 items-center"
                  >
                    <Calendar size={16} />
                    Export to calendar
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={async () => {
                      const { exportToDoc } = await import("../utils");
                      exportToDoc(trip, events);
                      posthog?.capture("export_to_doc", { trip_id: trip.id });
                    }}
                    className="flex gap-2 items-center"
                  >
                    <FileText size={16} />
                    Export to Word
                  </DropdownMenuItem>
                  {!anonTrip && <TripSyncMenuItem tripId={trip.id} />}
                  {isAdmin(trip.role) && (
                    <>
                      <DropdownMenuItem
                        onClick={handleEdit}
                        className="flex gap-2 items-center"
                      >
                        <Pencil size={16} />
                        Edit
                      </DropdownMenuItem>
                      {!anonTrip && !isDemo && (
                        <DropdownMenuItem
                          onClick={() => setModalType("publish")}
                          className="flex gap-2 items-center"
                        >
                          <Globe size={16} />
                          Publish as template
                        </DropdownMenuItem>
                      )}
                    </>
                  )}
                  {!anonTrip && (
                    <DropdownMenuItem
                      disabled={isRemoveLoading}
                      onClick={() => setIsModalOpen(true)}
                      className="flex gap-2 items-center text-error"
                    >
                      <SquareArrowRightExit size={16} />
                      Leave
                    </DropdownMenuItem>
                  )}
                  {isAdmin(trip.role) && (
                    <DropdownMenuItem
                      onClick={handleDelete}
                      className="flex gap-2 items-center text-error"
                    >
                      <Trash size={16} />
                      Delete
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-secondary">
            <span className="flex items-center gap-1.5 tabular-nums">
              <Calendar size={16} aria-hidden />
              {formatDateRange(startDate, endDate)}
            </span>
            <UserAvatarList users={userMemberships} />
            {showActions && (
              <button
                className="btn-menu p-1.5 text-text-secondary"
                aria-label="View Users"
                onClick={openUsersView}
              >
                <UserCog size={18} aria-hidden />
              </button>
            )}
          </div>
          {description && <p className="text-text-secondary">{description}</p>}
          {actions}
        </div>
      </div>
      {modalOpen && (
        <ConfirmModal
          open={modalOpen}
          onOpenChange={setIsModalOpen}
          confirmAction={handleLeave}
          title={`Leave ${trip.name}?`}
          confirmText="Leave"
        />
      )}
      {modalType === "edit" && (
        <EditTripModal
          trip={trip}
          open={true}
          onOpenChange={handleCloseModal}
        />
      )}
      {modalType === "publish" && (
        <PublishTemplateModal
          trip={trip}
          open={true}
          onOpenChange={handleCloseModal}
        />
      )}
      {modalType === "delete" && (
        <DeleteTripModal
          trip={trip}
          open={true}
          onOpenChange={handleCloseModal}
        />
      )}
      {modalType === "users" && (
        <ViewUsersModal open={true} onOpenChange={handleCloseModal} />
      )}
      {modalType === "register" && (
        <RegisterModal open={true} onOpenChange={handleCloseModal} />
      )}
    </div>
  );
}
