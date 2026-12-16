import * as yup from "yup";

export const wishlistNameSchema = yup.object({
  name: yup.string().trim().required("List name is required"),
});

export type WishlistNameSchema = yup.InferType<typeof wishlistNameSchema>;
