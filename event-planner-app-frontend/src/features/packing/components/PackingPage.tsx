import { useEffect, useState } from "react";
import { Backpack, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { usePostHog } from "@posthog/react";
import {
  EmptyState,
  SegmentedControl,
  StateGate,
  type SegmentedOption,
} from "../../../components";
import type { Trip } from "../../trips/types";
import {
  useAddPackingItemMutation,
  useGetPackingItemsQuery,
} from "../services/packingApiSlice";
import { useCreateAiTaskMutation } from "../../aiTasks/services/aiTaskApiSlice";
import { useTripAiTasks } from "../../aiTasks/hooks";
import { isActive } from "../../aiTasks/utils";
import { isApiError } from "../../api/utils";
import useLoadAnonTrip from "../../trips/hooks/useLoadAnonTrip";
import type { PackingitemSchema } from "../schema";
import { countPacked } from "../utils";
import PackingItemForm from "./PackingItemForm";
import PackingItems from "./PackingItems";
import PackingSkeleton from "./PackingSkeleton";

type PackingList = "personal" | "shared";

export default function PackingPage({ trip }: { trip: Trip }) {
  const { data, isLoading, isError, refetch } = useGetPackingItemsQuery({
    tripId: trip.id,
  });
  const [createAiTask, { isLoading: isQueueing }] = useCreateAiTaskMutation();
  const [addPackingItem, { isLoading: isAdding }] = useAddPackingItemMutation();
  const { tasks } = useTripAiTasks(trip.id);
  const isGenerating =
    isQueueing ||
    tasks.some((task) => task.type === "generate_packing" && isActive(task));
  const posthog = usePostHog();
  const { anonTrip } = useLoadAnonTrip();
  const [chosenList, setList] = useState<PackingList>("personal");
  // Anonymous visitors have no personal list, and the anon trip loads after the first render.
  const list = anonTrip ? "shared" : chosenList;

  const packingItems = data?.data ?? [];
  const personalItems = packingItems.filter((item) => !item.isShared);
  const sharedItems = packingItems.filter((item) => item.isShared);
  const isShared = list === "shared";
  const items = isShared ? sharedItems : personalItems;
  const packed = countPacked(items);

  useEffect(() => {
    posthog?.capture("packing_page_viewed", {
      trip_id: trip.id,
    });
  }, [posthog, trip.id]);

  const handleGenerate = async () => {
    try {
      await createAiTask({
        tripId: trip.id,
        type: "generate_packing",
      }).unwrap();
      toast.success(
        "Building your packing list. We'll let you know when it's ready.",
      );
    } catch (err) {
      toast.error(
        isApiError(err)
          ? err.data.message
          : "Could not start the packing list.",
      );
    }
  };

  const handleAdd = async (packingItem: PackingitemSchema) => {
    await addPackingItem({
      packingItem: { ...packingItem, isShared },
      tripId: trip.id,
    }).unwrap();
    posthog?.capture("packing_item_created", { trip_id: trip.id });
    toast.success("Item added.");
  };

  const generateButton = (
    <button
      type="button"
      onClick={handleGenerate}
      disabled={isGenerating}
      className="btn-secondary btn-sm rounded-md"
    >
      {isGenerating ? (
        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
      ) : (
        <Sparkles size={14} aria-hidden="true" />
      )}
      {isGenerating ? "Building packing list..." : "Generate packing list"}
    </button>
  );

  const emptyList = isGenerating ? (
    <div
      role="status"
      className="flex max-w-prose flex-col items-start gap-1.5 py-7"
    >
      <span className="mb-1.5 grid size-9 place-items-center rounded-lg bg-surface-muted text-text-secondary">
        <Sparkles size={18} aria-hidden="true" />
      </span>
      <h2 className="text-base font-semibold">Building your packing list…</h2>
      <p className="text-sm text-text-secondary">
        This takes a minute. You can leave this tab; we'll let you know when
        it's ready.
      </p>
    </div>
  ) : (
    <EmptyState
      icon={Backpack}
      message={isShared ? "No group gear yet" : "Your list is empty"}
      description={
        isShared
          ? "Add things the group shares, like a first aid kit or a speaker, so only one person packs them."
          : "Add items yourself, or generate a list from your trip's destination, dates and plans."
      }
      actions={
        isShared
          ? []
          : [
              {
                text: "Generate packing list",
                icon: Sparkles,
                className: "btn-primary",
                onClick: handleGenerate,
              },
            ]
      }
    />
  );

  const listOptions: SegmentedOption<PackingList>[] = [];
  if (!anonTrip) {
    listOptions.push({
      value: "personal",
      label: "My items",
      count: isLoading ? undefined : personalItems.length,
    });
  }
  listOptions.push({
    value: "shared",
    label: "Group gear",
    count: isLoading ? undefined : sharedItems.length,
  });

  return (
    <section aria-label="Packing" className="flex flex-col gap-4 pb-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<PackingList>
          label="Packing list"
          options={listOptions}
          value={list}
          onChange={setList}
        />
        {!isError && (items.length > 0 || isShared) && (
          <div className="ml-auto">{generateButton}</div>
        )}
      </div>
      <StateGate
        containerClasses="card"
        loadingStateProps={{
          isLoading,
          customSkeleton: (
            <div className="card">
              <PackingSkeleton />
            </div>
          ),
        }}
        errorStateProps={{
          isError,
          message: "Couldn't load your packing list",
          description:
            "Check your connection and try again. Items you've ticked are saved.",
          onRetry: refetch,
        }}
      >
        {items.length === 0 ? (
          <div className="card py-0">{emptyList}</div>
        ) : (
          <div className="card flex items-center gap-3 text-sm">
            <span>
              <b className="tabular-nums">
                {packed} of {items.length}
              </b>{" "}
              packed
            </span>
            <div
              role="progressbar"
              aria-label="Packed"
              aria-valuenow={packed}
              aria-valuemin={0}
              aria-valuemax={items.length}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted"
            >
              <div
                className="h-full rounded-full bg-brand-primary transition-all duration-500"
                style={{ width: `${(packed / items.length) * 100}%` }}
              />
            </div>
          </div>
        )}
        <div className="card">
          <PackingItemForm
            key={list}
            isShared={isShared}
            submitAction={handleAdd}
            isLoading={isAdding}
          />
        </div>
        {items.length > 0 && (
          <div className="card py-2">
            <PackingItems packingItems={items} tripId={trip.id} />
          </div>
        )}
      </StateGate>
    </section>
  );
}
