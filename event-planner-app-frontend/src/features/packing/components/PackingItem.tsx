import { useState } from "react";
import type { PackingItem } from "../types";
import {
  useUpdatePackingItemMutation,
  useDeletePackingItemMutation,
} from "../services/packingApiSlice";
import { Check, Edit2, MoreVertical, Trash2, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu";
import { toast } from "sonner";
import { isApiError } from "../../api/utils";

export default function PackingItemCard({
  packingItem,
  tripId,
}: {
  packingItem: PackingItem;
  tripId: number;
}) {
  const [updatePackingItem, { isLoading: isUpdating }] =
    useUpdatePackingItemMutation();
  const [deletePackingItem, { isLoading: isDeleting }] =
    useDeletePackingItemMutation();
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(packingItem.name);
  const [editCategory, setEditCategory] = useState(packingItem.category);

  const handleToggleCheck = async () => {
    try {
      await updatePackingItem({
        tripId,
        itemId: packingItem.id,
        updates: { isChecked: !packingItem.isChecked },
      }).unwrap();
      toast.success(packingItem.isChecked ? "Item unpacked." : "Item packed.");
    } catch (err) {
      if (isApiError(err)) {
        toast.error(err.data.message);
      } else {
        toast.error("Could not update the item.");
      }
    }
  };

  const handleDelete = async () => {
    try {
      await deletePackingItem({ tripId, itemId: packingItem.id }).unwrap();
      toast.success("Item deleted.");
    } catch (err) {
      if (isApiError(err)) {
        toast.error(err.data.message);
      } else {
        toast.error("Could not delete the item.");
      }
    }
  };

  const handleSaveEdit = async () => {
    if (!editName.trim()) return;
    try {
      await updatePackingItem({
        tripId,
        itemId: packingItem.id,
        updates: { name: editName.trim(), category: editCategory.trim() },
      }).unwrap();
      setIsEditing(false);
      toast.success("Item updated.");
    } catch (err) {
      if (isApiError(err)) {
        toast.error(err.data.message);
      } else {
        toast.error("Could not save the item.");
      }
    }
  };

  if (isEditing) {
    return (
      <li className="flex items-center gap-2 py-1.5">
        <input
          type="text"
          aria-label="Item name"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          className="min-w-0 flex-1 text-sm"
          autoFocus
        />
        <input
          type="text"
          aria-label="Category"
          value={editCategory}
          onChange={(e) => setEditCategory(e.target.value)}
          className="w-32 text-sm md:w-40"
        />
        <button
          type="button"
          aria-label="Save item"
          onClick={handleSaveEdit}
          disabled={isUpdating}
          className="btn-primary shrink-0 p-1.5"
        >
          <Check size={16} />
        </button>
        <button
          type="button"
          aria-label="Cancel editing"
          onClick={() => {
            setIsEditing(false);
            setEditName(packingItem.name);
            setEditCategory(packingItem.category);
          }}
          className="btn-menu shrink-0 p-1.5 text-text-secondary"
        >
          <X size={16} />
        </button>
      </li>
    );
  }

  const isChecked = packingItem.isChecked;

  return (
    <li className="grid grid-cols-[22px_minmax(0,1fr)_auto_32px] items-center gap-3 py-2 text-sm">
      <button
        type="button"
        role="checkbox"
        aria-checked={isChecked}
        aria-label={isChecked ? "Mark incomplete" : "Mark complete"}
        onClick={handleToggleCheck}
        disabled={isUpdating}
        className={`grid size-5 place-items-center rounded-md border-[1.5px] p-0 ${isChecked ? "border-brand-primary bg-brand-primary text-text-inverse" : "border-surface-border bg-surface"}`}
      >
        {isChecked && <Check size={14} strokeWidth={3} aria-hidden="true" />}
      </button>
      <span
        className={isChecked ? "text-text-secondary line-through" : undefined}
      >
        {packingItem.name}
      </span>
      <span className="text-xs text-text-secondary">
        {isChecked && packingItem.checkedBy?.username
          ? `Packed by ${packingItem.checkedBy.username}`
          : ""}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`${packingItem.name} options`}
          className="btn-menu p-1.5 text-text-secondary"
        >
          <MoreVertical size={16} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-36">
          <DropdownMenuItem
            onClick={() => setIsEditing(true)}
            className="flex items-center gap-2"
          >
            <Edit2 size={16} />
            Edit item
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={handleDelete}
            disabled={isDeleting}
            className="flex items-center gap-2 text-error"
          >
            <Trash2 size={16} />
            Delete item
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
