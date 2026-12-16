import {
  Calendar,
  Edit,
  MapPin,
  Trash,
  Copy,
  ExternalLink,
  MoreVertical,
  Eye,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  useDeleteWishlistItemMutation,
  usePromoteWishlistItemMutation,
  useVoteForWishlistItemMutation,
} from "../services/wishlistApiSlice";
import { isApiError, isFetchBaseQueryError } from "../../api/utils";
import PromoteItemModal from "./PromoteItemModal";
import ConfirmModal from "../../../components/ConfirmModal";
import type { WishlistItem } from "../types";
import { useDispatch, useSelector } from "react-redux";
import {
  setIsMapView,
  setSelectedWishlistItem,
} from "../../maps/service/mapSlice";
import { useParams } from "react-router";
import type { RootState } from "../../../store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { countVotes } from "../utils";
import AddItemForm from "./AddItemForm";
import { CITY_RADIUS } from "../../maps/constants";
import { useGetTripQuery } from "../../trips/services/tripsApiSlice";
import { usePostHog } from "@posthog/react";
import useLoadAnonTrip from "../../trips/hooks/useLoadAnonTrip";

interface WishlistItemViewProps {
  item: WishlistItem;
  editable: boolean;
  onScheduleClick: () => void;
  onDeleteClick: () => void;
  editItem: () => void;
  voteForItem: (vote: number) => void;
  isVoteLoading: boolean;
  userDidUpvote: boolean;
  userDidDownvote: boolean;
}

function WishlistItemView({
  item,
  editable,
  onScheduleClick,
  onDeleteClick,
  editItem,
  voteForItem,
  isVoteLoading,
  userDidUpvote,
  userDidDownvote,
}: WishlistItemViewProps) {
  const dispatch = useDispatch();

  const handleCopyAddress = () => {
    if (!item.address) return;
    navigator.clipboard.writeText(item.address);
    toast.info("Address copied.");
  };

  const handleOpenInMaps = () => {
    if (!item.address) return;

    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.name)},${encodeURIComponent(item.address)}`,
      "_blank",
    );
  };

  const handleView = () => {
    dispatch(setSelectedWishlistItem(item));
    dispatch(setIsMapView(true));
  };

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h4 className="flex flex-wrap items-center gap-2 font-semibold text-text-primary">
          {item.name}
          {item.isPromoted && (
            <span className="text-xs font-normal text-text-secondary">
              Scheduled
            </span>
          )}
        </h4>
        {item.address && (
          <div className="flex min-w-0 items-center gap-1.5 text-sm text-text-secondary">
            <MapPin size={14} className="shrink-0" />
            <span className="truncate">{item.address}</span>
          </div>
        )}
        {item.description && (
          <p className="text-sm text-text-secondary">{item.description}</p>
        )}
        <div className="mt-1 -ml-2 flex gap-1">
          <button
            type="button"
            aria-label={`Like ${item.name}`}
            aria-pressed={userDidUpvote}
            className={`btn-menu btn-sm tabular-nums ${userDidUpvote ? "text-success" : "text-text-secondary"}`}
            onClick={() => voteForItem(1)}
            disabled={isVoteLoading}
          >
            <ThumbsUp size={14} />
            {countVotes(item.votes, true)}
          </button>
          <button
            type="button"
            aria-label={`Dislike ${item.name}`}
            aria-pressed={userDidDownvote}
            className={`btn-menu btn-sm tabular-nums ${userDidDownvote ? "text-error" : "text-text-secondary"}`}
            onClick={() => voteForItem(-1)}
            disabled={isVoteLoading}
          >
            <ThumbsDown size={14} />
            {countVotes(item.votes, false)}
          </button>
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${item.name} options`}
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
          {editable && (
            <>
              <DropdownMenuSeparator />
              {!item.isPromoted && (
                <DropdownMenuItem
                  onClick={onScheduleClick}
                  className="flex gap-2 items-center"
                >
                  <Calendar size={16} /> Schedule
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                className="flex gap-2 items-center"
                onClick={editItem}
              >
                <Edit size={16} /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={onDeleteClick}
                className="flex gap-2 items-center text-error"
              >
                <Trash size={16} />
                Delete
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

interface WishlistItemCardProps {
  item: WishlistItem;
  editable: boolean;
  onEdit?: () => void;
}

export default function WishlistItemCard({
  item,
  editable,
  onEdit,
}: WishlistItemCardProps) {
  const tripId = Number(useParams()?.tripId);
  const { data } = useGetTripQuery(tripId);
  const trip = data?.data;
  const [isEditingWishlistItem, setIsEditingWishlistItem] = useState(false);

  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const posthog = usePostHog();
  const [deleteItem, { isLoading: isDeleting }] =
    useDeleteWishlistItemMutation();
  const [promoteItem] = usePromoteWishlistItemMutation();
  const [voteForItem, { isLoading: isVoteLoading }] =
    useVoteForWishlistItemMutation();
  const userId = useSelector((state: RootState) => state.auth.userId);
  const { anonTrip } = useLoadAnonTrip();

  const handleVote = async (vote: number) => {
    if (anonTrip) {
      toast.warning("You must be registered to vote on wishlist items.");
      return;
    }
    try {
      await voteForItem({
        tripId,
        wishlistId: item.wishlistId,
        wishlistItemId: item.id,
        vote,
      }).unwrap();
      posthog?.capture("wishlist_item_vote_created", {
        trip_id: tripId,
        wishlist_id: item.wishlistId,
        wishlist_item_id: item.id,
      });
      toast.success("Vote recorded!");
    } catch (err) {
      if (isApiError(err)) {
        return toast.error(err.data.message);
      } else {
        toast.error("Could not vote.");
      }
    }
  };
  const handleDelete = async () => {
    try {
      await deleteItem({
        tripId,
        wishlistId: item.wishlistId,
        itemId: item.id,
      }).unwrap();
      toast.success("Item removed from wishlist.");
      setShowDeleteConfirm(false);
    } catch {
      toast.error("Failed to remove item");
    }
  };

  const handleSchedule = async (startAt: string, endAt: string) => {
    try {
      await promoteItem({
        tripId,
        wishlistId: item.wishlistId,
        itemId: item.id,
        startAt,
        endAt,
      }).unwrap();
      posthog?.capture("wishlist_item_promoted", { trip_id: tripId });
      setIsScheduleModalOpen(false);
      toast.success("Successfully scheduled event!");
    } catch (err) {
      if (isFetchBaseQueryError(err)) {
        toast.error(
          (err.data as { message: string }).message ||
            "Failed to schedule event.",
        );
      } else {
        posthog?.captureException(err);
        toast.error("Sorry! Something went wrong...");
      }
    }
  };

  const userDidUpvote = item.votes.some(
    (vote) => vote.user.id === userId && vote.isThumbsUp,
  );
  const userDidDownvote = item.votes.some(
    (vote) => vote.user.id === userId && !vote.isThumbsUp,
  );
  const dispatch = useDispatch();

  if (!trip) return null;

  const cityBounds = {
    north: trip.latitude + CITY_RADIUS,
    south: trip.latitude - CITY_RADIUS,
    east: trip.longitude + CITY_RADIUS,
    west: trip.longitude - CITY_RADIUS,
  };

  return (
    <>
      <WishlistItemView
        item={item}
        editable={editable}
        onScheduleClick={() => {
          setIsScheduleModalOpen(true);
        }}
        onDeleteClick={() => setShowDeleteConfirm(true)}
        editItem={() => setIsEditingWishlistItem(true)}
        voteForItem={handleVote}
        isVoteLoading={isVoteLoading}
        userDidUpvote={userDidUpvote}
        userDidDownvote={userDidDownvote}
      />

      {isScheduleModalOpen && (
        <PromoteItemModal
          item={item}
          startDate={trip.startDate}
          endDate={trip.endDate}
          onSchedule={handleSchedule}
          open={isScheduleModalOpen}
          onOpenChange={setIsScheduleModalOpen}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmModal
          title="Remove wishlist item"
          confirmText="Remove"
          confirmAction={handleDelete}
          open={showDeleteConfirm}
          onOpenChange={setShowDeleteConfirm}
          confirmButtonProps={{ disabled: isDeleting }}
        >
          <p className="py-4 text-sm text-text-secondary">
            Are you sure you want to remove{" "}
            <strong className="text-text-primary">{item.name}</strong> from the
            wishlist?
          </p>
        </ConfirmModal>
      )}
      {isEditingWishlistItem && (
        <ConfirmModal
          open={isEditingWishlistItem}
          onOpenChange={setIsEditingWishlistItem}
          title="Edit wishlist item"
          hideButtons
        >
          <AddItemForm
            cityBounds={cityBounds}
            onCancel={() => {
              setIsEditingWishlistItem(false);
            }}
            selectedItem={item}
            tripId={trip.id}
            wishlistId={item.wishlistId}
            onSuccess={() => {
              setIsEditingWishlistItem(false);
              dispatch(setSelectedWishlistItem(null));
              onEdit?.();
            }}
          />
        </ConfirmModal>
      )}
    </>
  );
}
