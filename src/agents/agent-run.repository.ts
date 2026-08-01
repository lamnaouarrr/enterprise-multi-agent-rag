import type { AgentRunRecord, SaveAgentRunInput } from "./agent.types.js";

export class AgentRunRepositoryUnavailableError extends Error {
  public constructor() {
    super("Agent run repository is unavailable");
    this.name = "AgentRunRepositoryUnavailableError";
  }
}

export interface AgentRunRepository {
  save(input: SaveAgentRunInput): Promise<AgentRunRecord>;
}
