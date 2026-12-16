import { useState } from "react";
import { toast } from "sonner";
import { isApiError, isFetchBaseQueryError } from "../../api/utils";
import { useCreateWishlistMutation } from "../services/wishlistApiSlice";
import { usePostHog } from "@posthog/react";

interface AddWishlistFormProps {
  tripId: number;
  onSuccess?: () => void;
}

export default function AddWishlistForm({
  tripId,
  onSuccess = () => {},
}: AddWishlistFormProps) {
  const [name, setName] = useState("");
  const [createWishlist] = useCreateWishlistMutation();
  const posthog = usePostHog();

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      await createWishlist({ tripId, name: name.trim() }).unwrap();
      posthog?.capture("wishlist_created", {
        name: name.trim(),
        trip_id: tripId,
      });
      setName("");
      toast.success("List created.");
      onSuccess();
    } catch (err) {
      if (isFetchBaseQueryError(err)) {
        posthog?.captureException(err, {
          feature: "wishlist_creation",
          action: "wishlist_created",
        });
      }
      toast.error(
        isApiError(err) ? err.data.message : "Could not create the list.",
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="text"
        placeholder="e.g., Cool Bars, Restaurants, sightseeing"
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="List name"
        className="flex-1 text-sm"
        autoFocus
      />
      <button type="submit" className="btn-primary btn-sm">
        Save
      </button>
    </form>
  );
}
