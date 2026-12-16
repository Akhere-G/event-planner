import { useState } from "react";
import { Edit, MoreVertical, Plus, Trash } from "lucide-react";
import { toast } from "sonner";
import AddItemForm from "./AddItemForm";
import WishlistItemCard from "./WishlistItemCard";
import RenameWishlistModal from "./RenameWishlistModal";
import type { Wishlist } from "../types";
import type { CityBounds } from "../../maps/types";
import { Accordion, ConfirmModal } from "../../../components";
import {
  useDeleteWishlistMutation,
  useUpdateWishlistMutation,
} from "../services/wishlistApiSlice";
import { isApiError } from "../../api/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { activityCountLabel, sortByVotes } from "../utils";

interface WishlistCardProps {
  wishlist: Wishlist;
  tripId: number;
  editable: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  cityBounds: CityBounds;
}

export default function WishlistCard({
  wishlist,
  tripId,
  editable,
  isExpanded,
  onToggle,
  cityBounds,
}: WishlistCardProps) {
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [updateWishlist] = useUpdateWishlistMutation();
  const [deleteWishlist, { isLoading: isDeleteLoading }] =
    useDeleteWishlistMutation();

  const renameWishlist = async (name: string) => {
    try {
      await updateWishlist({ name, tripId, wishlistId: wishlist.id }).unwrap();
      toast.success("List renamed.");
    } catch (err) {
      toast.error(
        isApiError(err) ? err.data.message : "Could not rename the list.",
      );
      throw err;
    }
  };

  const confirmDelete = async () => {
    try {
      await deleteWishlist({ tripId, wishlistId: wishlist.id }).unwrap();
      toast.success("List deleted.");
    } catch (err) {
      toast.error(
        isApiError(err) ? err.data.message : "Could not delete the list.",
      );
    }
  };

  const items = sortByVotes(wishlist.items);

  return (
    <li>
      <Accordion
        open={isExpanded}
        onOpenChange={onToggle}
        headerStyles="px-2 py-3 hover:no-underline"
        TitleComponent={() => (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className="text-base font-semibold text-text-primary">
              {wishlist.name}
            </span>
            <span className="text-sm font-normal text-text-secondary tabular-nums">
              {activityCountLabel(items.length)}
            </span>
          </div>
        )}
        ActionsComponent={() =>
          editable ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`${wishlist.name} options`}
                className="btn-menu p-2 text-text-secondary"
              >
                <MoreVertical size={16} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => setIsRenaming(true)}
                  className="flex items-center gap-2"
                >
                  <Edit size={16} /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isDeleteLoading}
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="flex items-center gap-2 text-error"
                >
                  <Trash size={16} /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <></>
          )
        }
        ContentComponent={() => (
          <div className="px-2">
            {items.length === 0 ? (
              <p className="py-2 text-text-secondary">
                No activities added yet.
              </p>
            ) : (
              <ul className="divide-y divide-surface-border">
                {items.map((item) => (
                  <WishlistItemCard
                    key={item.id}
                    item={item}
                    editable={editable}
                  />
                ))}
              </ul>
            )}
            {editable &&
              (isAddingItem ? (
                <div className="pt-3">
                  <AddItemForm
                    tripId={tripId}
                    wishlistId={wishlist.id}
                    cityBounds={cityBounds}
                    onSuccess={() => setIsAddingItem(false)}
                    onCancel={() => setIsAddingItem(false)}
                    selectedItem={null}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsAddingItem(true)}
                  className="btn-menu btn-sm mt-1 text-text-secondary"
                >
                  <Plus size={14} /> Add activity
                </button>
              ))}
          </div>
        )}
      />

      {isRenaming && (
        <RenameWishlistModal
          name={wishlist.name}
          open={isRenaming}
          onOpenChange={setIsRenaming}
          onRename={renameWishlist}
        />
      )}

      {isDeleteModalOpen && (
        <ConfirmModal
          open={isDeleteModalOpen}
          onOpenChange={setIsDeleteModalOpen}
          confirmAction={confirmDelete}
          title={`Delete ${wishlist.name}?`}
        />
      )}
    </li>
  );
}
