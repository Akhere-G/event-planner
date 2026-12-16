import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FormInput } from "../../../components";
import { packingItemSchema, type PackingitemSchema } from "../schema";
import { isApiError } from "../../api/utils";

const PRESET_CATEGORIES = [
  "Clothing",
  "Toiletries",
  "Electronics",
  "Documents",
  "Specialty Gear",
  "Misc",
];

export default function PackingItemForm({
  submitAction,
  isShared = false,
  isLoading,
}: {
  isShared?: boolean;
  submitAction: (packingItem: PackingitemSchema) => Promise<void>;
  isLoading: boolean;
}) {
  const { register, formState, handleSubmit, setValue } =
    useForm<PackingitemSchema>({
      resolver: yupResolver(packingItemSchema),
      defaultValues: {
        category: isShared ? "Shared" : "Clothing",
        isShared,
        name: "",
      },
    });

  const onSubmit = async (data: PackingitemSchema) => {
    try {
      await submitAction({
        name: data.name.trim(),
        category: data.category.trim(),
        isShared: data.isShared ?? isShared,
      });
      setValue("name", "");
    } catch (err) {
      toast.error(
        isApiError(err) ? err.data.message : "Could not add the item.",
      );
    }
  };

  const listId = `packing-categories-${isShared ? "shared" : "personal"}`;

  return (
    <form
      aria-label={isShared ? "Add a group item" : "Add a personal item"}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_160px_auto]"
      onSubmit={handleSubmit(onSubmit)}
    >
      <FormInput
        label={isShared ? "Group item" : "Personal item"}
        placeholder="Add an item"
        {...register("name")}
        errorMessage={formState.errors.name?.message}
        formClassNames="col-span-2 sm:col-span-1"
      />
      <FormInput
        label="Category"
        list={listId}
        {...register("category")}
        errorMessage={formState.errors.category?.message}
      />
      <datalist id={listId}>
        {PRESET_CATEGORIES.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>
      <button
        type="submit"
        className="btn-primary btn-sm h-10"
        disabled={isLoading}
      >
        <Plus size={14} aria-hidden="true" />
        {isLoading ? "Adding..." : "Add"}
      </button>
    </form>
  );
}
