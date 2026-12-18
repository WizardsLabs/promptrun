import type { ConversationTurn, Metrics, ToolCall } from "./run-result.js";

export interface AskOptions {
  system?: string;
  tools?: Array<{
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  }>;
  temperature?: number;
  maxTokens?: number;
  metadata?: Record<string, unknown>;
}

export interface TargetResponse {
  text: string;
  raw?: unknown;
  metrics: Metrics;
  toolCalls: ToolCall[];
  turns: ConversationTurn[];
  /** Wall-clock latency for this ask */
  latencyMs: number;
}

export interface SimulateUserOptions {
  goal: string;
  persona?: string;
  maxTurns?: number;
}

export interface ConversationHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  simulateUser(options: SimulateUserOptions): Promise<TargetResponse>;
  getTurns(): ConversationTurn[];
}

export interface TargetHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  startConversation(options?: AskOptions): ConversationHandle;
  readonly name: string;
  readonly kind: "http" | "fn" | "provider" | "agent";
}
