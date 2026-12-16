import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { ConfirmModal, FormInput } from "../../../components";
import { wishlistNameSchema, type WishlistNameSchema } from "../schema";

export default function RenameWishlistModal({
  name,
  open,
  onOpenChange,
  onRename,
}: {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRename: (name: string) => Promise<void>;
}) {
  const { register, handleSubmit, formState } = useForm<WishlistNameSchema>({
    resolver: yupResolver(wishlistNameSchema),
    defaultValues: { name },
  });

  return (
    <ConfirmModal
      open={open}
      onOpenChange={onOpenChange}
      title="Rename list"
      confirmText="Save"
      confirmButtonProps={{
        type: "submit",
        form: "rename-wishlist-form",
        disabled: formState.isSubmitting,
      }}
    >
      <form
        id="rename-wishlist-form"
        className="p-4"
        onSubmit={handleSubmit(async (data) => {
          await onRename(data.name);
          onOpenChange(false);
        })}
      >
        <FormInput
          label="List name"
          autoFocus
          {...register("name")}
          errorMessage={formState.errors.name?.message}
        />
      </form>
    </ConfirmModal>
  );
}
