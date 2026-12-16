import type { PackingItem } from "./types";

export interface PackingCategory {
  category: string;
  items: PackingItem[];
}

const categoryName = (item: PackingItem) => {
  const raw = item.category.trim() || "Misc";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

/** Items under their category, categories in the order they first appear. */
export const groupPackingItems = (items: PackingItem[]) => {
  const groups: PackingCategory[] = [];
  for (const item of items) {
    const category = categoryName(item);
    const group = groups.find((existing) => existing.category === category);
    if (group) {
      group.items.push(item);
    } else {
      groups.push({ category, items: [item] });
    }
  }
  return groups;
};

export const countPacked = (items: PackingItem[]) => {
  let packed = 0;
  for (const item of items) {
    if (item.isChecked) packed += 1;
  }
  return packed;
};
