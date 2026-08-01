import { apiKeyPattern, generateApiKey, hashApiKey } from "../../src/auth/api-key.js";

describe("tenant API keys", () => {
  it("generates high-entropy keys and stores only deterministic hashes", () => {
    const first = generateApiKey();
    const second = generateApiKey();
    expect(first).toMatch(apiKeyPattern);
    expect(second).toMatch(apiKeyPattern);
    expect(first).not.toBe(second);
    expect(hashApiKey(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashApiKey(first)).toBe(hashApiKey(first));
    expect(hashApiKey(first)).not.toContain(first);
  });
});
