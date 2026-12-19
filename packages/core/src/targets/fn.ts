import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type { ConversationTurn, ToolCall } from "../types/run-result.js";
import { recordToolEvents } from "../engine/context.js";
import { buildMetrics, emptyMetrics } from "../engine/metrics.js";
import { attachAudioTranscript, userTurn } from "./multimodal.js";

export type FnHandlerResult =
  | string
  | {
      text: string;
      toolCalls?: ToolCall[];
      raw?: unknown;
      /** RAG context passages attached to the response */
      contexts?: string[];
      /** RAG chunks with ids */
      retrieved?: Array<{ id: string; text: string }>;
      /** Spoken-reply transcript when the ask included audio */
      transcript?: string;
    };

export interface FnTargetOptions {
  name?: string;
  /** Model id used for cost estimation (must appear in `config.prices` / PRICE_TABLE). */
  model?: string;
  handler: (
    prompt: string,
    options?: AskOptions & { history?: ConversationTurn[] },
  ) => Promise<FnHandlerResult> | FnHandlerResult;
}

export function createFnTarget(opts: FnTargetOptions): TargetHandle {
  const name = opts.name ?? "fn";

  async function askOnce(
    prompt: string,
    options?: AskOptions,
    history: ConversationTurn[] = [],
  ): Promise<TargetResponse> {
    const started = Date.now();
    const result = await opts.handler(prompt, { ...options, history });
    const latencyMs = Date.now() - started;
    const text = typeof result === "string" ? result : result.text;
    const toolCalls =
      typeof result === "string" ? [] : (result.toolCalls ?? []);
    const raw = typeof result === "string" ? undefined : result.raw;
    const contexts =
      typeof result === "string" ? undefined : result.contexts;
    const retrieved =
      typeof result === "string" ? undefined : result.retrieved;
    const transcript =
      typeof result === "string" ? undefined : result.transcript;
    if (toolCalls.length) {
      recordToolEvents(toolCalls);
    }
    return attachAudioTranscript(
      {
        text,
        raw,
        latencyMs,
        toolCalls,
        contexts,
        retrieved,
        turns: [
          ...history,
          userTurn(prompt, options),
          { role: "assistant", content: text, toolCalls, latencyMs },
        ],
        metrics: buildMetrics({
          latencyMs,
          prompt,
          completion: text,
          model: opts.model ?? "fn",
        }),
      },
      options,
      transcript,
    );
  }

  function startConversation(options?: AskOptions): ConversationHandle {
    const turns: ConversationTurn[] = [];
    if (options?.system) turns.push({ role: "system", content: options.system });

    return {
      async ask(prompt, askOpts) {
        const response = await askOnce(prompt, askOpts ?? options, turns);
        const added = response.turns.slice(turns.length);
        turns.push(...added);
        return { ...response, turns: [...turns] };
      },
      async simulateUser(sim: SimulateUserOptions) {
        const maxTurns = sim.maxTurns ?? 4;
        let last: TargetResponse = {
          text: "",
          latencyMs: 0,
          toolCalls: [],
          turns: [],
          metrics: emptyMetrics(),
        };
        for (let i = 0; i < maxTurns; i++) {
          const userMsg =
            i === 0
              ? `[persona=${sim.persona ?? "user"}] Goal: ${sim.goal}`
              : `Continue: ${sim.goal}`;
          last = await askOnce(userMsg, options, turns);
          turns.push(
            { role: "user", content: userMsg },
            {
              role: "assistant",
              content: last.text,
              toolCalls: last.toolCalls,
              latencyMs: last.latencyMs,
            },
          );
        }
        return { ...last, turns: [...turns] };
      },
      getTurns: () => [...turns],
    };
  }

  return {
    name,
    kind: "fn",
    ask: (p, o) => askOnce(p, o),
    startConversation,
  };
}
