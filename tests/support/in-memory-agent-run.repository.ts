import { ObjectId } from "mongodb";

import type { AgentRunRepository } from "../../src/agents/agent-run.repository.js";
import type { AgentRunRecord, SaveAgentRunInput } from "../../src/agents/agent.types.js";

export class InMemoryAgentRunRepository implements AgentRunRepository {
  public readonly runs: AgentRunRecord[] = [];

  public save(input: SaveAgentRunInput): Promise<AgentRunRecord> {
    const run = { id: new ObjectId().toHexString(), ...input };
    this.runs.push(run);
    return Promise.resolve(run);
  }
}
