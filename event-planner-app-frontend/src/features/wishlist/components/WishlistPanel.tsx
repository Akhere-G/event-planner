import { useState } from "react";
import { useGetWishlistsQuery } from "../services/wishlistApiSlice";
import { canUserEdit } from "../../users/utils";
import { ListPlus } from "lucide-react";
import type { Wishlist } from "../types";
import AddWishlistForm from "./AddWishlistForm";
import WishlistCard from "./WishlistCard";
import { getCityBounds } from "../../maps/utils";
import { StateGate } from "../../../components";

interface WishlistPanelProps {
  tripId: number;
  role: string;
  startDate: string;
  endDate: string;
  latitude: number;
  longitude: number;
}

export default function WishlistPanel({
  tripId,
  role,
  latitude,
  longitude,
}: WishlistPanelProps) {
  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = useGetWishlistsQuery(tripId);
  const wishlists = response?.data || [];

  const [showWishlistForm, setShowWishlistForm] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<
    Record<number, boolean>
  >({});

  const editable = canUserEdit(role);

  const cityBounds = getCityBounds({ latitude, longitude });

  const toggleWishlist = (catId: number) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catId]: prev[catId] !== undefined ? !prev[catId] : false,
    }));
  };

  return (
    <div className="flex flex-col gap-2">
      {editable && (
        <div>
          <button
            type="button"
            onClick={() => setShowWishlistForm(!showWishlistForm)}
            className="btn-secondary btn-sm"
          >
            <ListPlus size={14} />
            New list
          </button>
        </div>
      )}

      {showWishlistForm && (
        <AddWishlistForm
          tripId={tripId}
          onSuccess={() => setShowWishlistForm(false)}
        />
      )}

      <StateGate
        loadingStateProps={{ isLoading }}
        errorStateProps={{
          isError,
          message: "Couldn't load your wishlists",
          onRetry: refetch,
        }}
        emptyStateProps={{
          isEmpty: wishlists.length === 0,
          height: 50,
          message: "No lists yet",
          description:
            "Make a list of places you might visit and vote on them.",
        }}
      >
        <ul className="divide-y divide-surface-border">
          {wishlists.map((wishlist: Wishlist) => (
            <WishlistCard
              key={wishlist.id}
              wishlist={wishlist}
              tripId={tripId}
              editable={editable}
              isExpanded={expandedCategories[wishlist.id] ?? true}
              onToggle={() => toggleWishlist(wishlist.id)}
              cityBounds={cityBounds}
            />
          ))}
        </ul>
      </StateGate>
    </div>
  );
}
