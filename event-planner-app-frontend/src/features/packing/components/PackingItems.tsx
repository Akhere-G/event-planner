import type { PackingItem as PackingItemType } from "../types";
import PackingItemCard from "./PackingItem";
import { countPacked, groupPackingItems } from "../utils";

export default function PackingItems({
  packingItems,
  tripId,
}: {
  packingItems: PackingItemType[];
  tripId: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      {groupPackingItems(packingItems).map(({ category, items }) => {
        const packed = countPacked(items);
        return (
          <section key={category} aria-label={category}>
            <h3 className="flex gap-2 pt-2 pb-1 text-[13px] font-semibold text-text-secondary">
              {category}
              <span className="font-normal tabular-nums">
                {packed}/{items.length}
              </span>
            </h3>
            <ul className="divide-y divide-surface-border">
              {items.map((item) => (
                <PackingItemCard
                  key={item.id}
                  packingItem={item}
                  tripId={tripId}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
