import { z } from "zod";

export const rotationParamsSchema = z.object({
  collectionId: z.string().trim().min(1).max(64),
});

export const setRotationSchema = z.object({
  enabled: z.boolean(),
});

export type SetRotationInput = z.infer<typeof setRotationSchema>;
