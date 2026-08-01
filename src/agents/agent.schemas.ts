import { z } from "zod";

export const supervisorOutputSchema = z.object({
  route: z.enum(["retrieve", "insufficient"]),
  retrievalQuery: z.string().trim().min(1).max(2_000)
});

export const retrievalSpecialistOutputSchema = z.object({
  query: z.string().trim().min(1).max(2_000),
  resultCount: z.number().int().min(0).max(100),
  attempt: z.number().int().min(1).max(2)
});

export const writerOutputSchema = z.object({
  answer: z.string().trim().min(1).max(20_000),
  citations: z.array(z.object({ evidenceId: z.string().regex(/^E[1-9][0-9]*$/) })).max(50),
  insufficientEvidence: z.boolean()
});

export const reviewerOutputSchema = z.object({
  verdict: z.enum(["approved", "retry", "insufficient"]),
  retryQuery: z.string().trim().max(2_000).default(""),
  feedback: z.string().trim().max(500).default("")
});

export const supervisorJsonSchema = {
  type: "object",
  properties: {
    route: { type: "string", enum: ["retrieve", "insufficient"] },
    retrievalQuery: { type: "string" }
  },
  required: ["route", "retrievalQuery"]
} as const;

export const writerJsonSchema = {
  type: "object",
  properties: {
    answer: { type: "string" },
    citations: {
      type: "array",
      items: {
        type: "object",
        properties: { evidenceId: { type: "string" } },
        required: ["evidenceId"]
      }
    },
    insufficientEvidence: { type: "boolean" }
  },
  required: ["answer", "citations", "insufficientEvidence"]
} as const;

export const reviewerJsonSchema = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["approved", "retry", "insufficient"] },
    retryQuery: { type: "string" },
    feedback: { type: "string" }
  },
  required: ["verdict", "retryQuery", "feedback"]
} as const;
