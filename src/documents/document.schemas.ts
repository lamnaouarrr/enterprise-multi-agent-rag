import { z } from "zod";

export const documentIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Document ID must be a 24-character hexadecimal ObjectId");

export const listDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["processing", "ready", "failed"]).optional()
});
