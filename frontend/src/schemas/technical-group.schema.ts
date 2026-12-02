import { z } from "zod";
import { isNumericOnly } from "./topic.schema";

export const technicalGroupFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Technical group code is required")
    .max(50, "Code cannot exceed 50 characters")
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, digits, '_' and '-'")
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(1, "Technical group name is required")
    .max(100, "Name cannot exceed 100 characters")
    .refine((v) => !isNumericOnly(v), {
      message: "Technical Group name must be text (cannot be only numbers)",
    }),
  displayOrder: z
    .union([z.number(), z.string()])
    .transform((v) => (v === "" ? 0 : Number(v)))
    .refine((v) => !Number.isNaN(v), { message: "Display order must be a valid number" })
    .refine((v) => Number.isInteger(v), { message: "Display order must be an integer" })
    .refine((v) => v >= 0, { message: "Display order must not be negative" }),
  description: z
    .string()
    .max(500, "Description cannot exceed 500 characters")
    .optional()
    .default(""),
  isActive: z.boolean().default(true),
});

export type TechnicalGroupFormInput = z.input<typeof technicalGroupFormSchema>;
export type TechnicalGroupFormValues = z.output<typeof technicalGroupFormSchema>;
