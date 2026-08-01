import { z } from "zod";

export const modelRagOutputSchema = z.object({
  answer: z.string().trim().min(1).max(20_000),
  citations: z.array(z.object({ evidenceId: z.string().regex(/^E[1-9][0-9]*$/) })).max(50),
  insufficientEvidence: z.boolean()
});

export function createRagRequestSchema(options: {
  maxQuestionChars: number;
  defaultTopK: number;
  maxTopK: number;
}) {
  return z.object({
    conversationId: z.string().regex(/^[a-fA-F0-9]{24}$/).nullable().optional(),
    message: z.string().trim().min(1).max(options.maxQuestionChars),
    documentIds: z.array(z.string().regex(/^[a-fA-F0-9]{24}$/)).max(20).default([]),
    topK: z.number().int().min(1).max(options.maxTopK).default(options.defaultTopK)
  });
}
