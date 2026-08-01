import { createHash, randomBytes } from "node:crypto";

export const apiKeyPattern = /^erag_[A-Za-z0-9_-]{43}$/;

export function generateApiKey(): string {
  return `erag_${randomBytes(32).toString("base64url")}`;
}

export function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey, "utf8").digest("hex");
}
