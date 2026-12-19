import type {
  AskAudio,
  AskImage,
  ConversationTurn,
  Metrics,
  RetrievedChunk,
  ToolCall,
} from "./run-result.js";

export type { AskAudio, AskImage, RetrievedChunk } from "./run-result.js";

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
  /**
   * Full chat transcript for this completion.
   * When set, the provider/agent send this list as `messages` instead of
   * building a one-shot `[system?, user(prompt)]` request from `ask`'s prompt.
   */
  messages?: ConversationTurn[];
  /**
   * Multimodal image inputs for this ask (provider/http).
   * Each entry is a remote `url` and/or inline `base64` (optional `mimeType`).
   */
  images?: AskImage[];
  /**
   * Audio clip(s) for this ask (provider/http).
   * A single clip or a list. Raw bytes stay on the request; results store summaries.
   */
  audio?: AskAudio | AskAudio[];
}

/** One delta from an SSE/NDJSON stream. */
export interface StreamChunk {
  index: number;
  /** Text appended in this chunk */
  delta: string;
  /** Full assistant text after this chunk */
  text: string;
  /** Milliseconds from request start when this chunk arrived */
  offsetMs: number;
}

export interface TargetResponse {
  text: string;
  raw?: unknown;
  metrics: Metrics;
  toolCalls: ToolCall[];
  turns: ConversationTurn[];
  /** Wall-clock latency for this ask */
  latencyMs: number;
  /** Time to first token (streaming targets only) */
  ttftMs?: number;
  /** Ordered stream chunks (streaming targets only) */
  streamChunks?: StreamChunk[];
  /**
   * Retrieved context passages used to answer (RAG).
   * Prefer plain strings when ids are not needed; use `retrieved` for id+text.
   */
  contexts?: string[];
  /** Retrieved chunks with stable ids (RAG). */
  retrieved?: RetrievedChunk[];
  /**
   * Transcript of the spoken reply when the ask included audio.
   * Falls back to `text` in `toHaveTranscriptContaining`.
   */
  transcript?: string;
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
  readonly kind: "http" | "fn" | "provider" | "agent" | "mcp";
}
