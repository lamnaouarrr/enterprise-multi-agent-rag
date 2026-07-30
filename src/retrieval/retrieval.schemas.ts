import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);

export function createRetrievalSearchSchema(maxTopK: number, defaultTopK: number) {
  return z.object({
    query: z.string().trim().min(1).max(2_000),
    topK: z.number().int().min(1).max(maxTopK).default(defaultTopK),
    documentIds: z.array(objectIdSchema).max(20).default([])
  });
}
