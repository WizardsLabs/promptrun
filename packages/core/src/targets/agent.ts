import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type { ConversationTurn, ToolCall } from "../types/run-result.js";
import { emptyMetrics } from "../engine/metrics.js";
import { createProviderTarget, type ProviderTargetOptions } from "./provider.js";
import { getActiveRecorder, recordingKey } from "../record/index.js";
import { userTurn } from "./multimodal.js";

export interface AgentTool {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface AgentTargetOptions extends ProviderTargetOptions {
  tools: AgentTool[];
  maxToolRounds?: number;
}

/**
 * Agent target: OpenAI-compatible chat with tool call capture + local execution.
 * Each model round receives the full conversation (user / assistant / tool turns).
 */
export function createAgentTarget(opts: AgentTargetOptions): TargetHandle {
  const provider = createProviderTarget({
    ...opts,
    name: opts.name ?? "agent",
  });
  const maxRounds = opts.maxToolRounds ?? 3;

  async function runAgent(
    prompt: string,
    options?: AskOptions,
    history: ConversationTurn[] = [],
  ): Promise<TargetResponse> {
    const toolsSpec = opts.tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
    const allToolCalls: ToolCall[] = [];
    const turns: ConversationTurn[] = [...history];
    if (!turns.some((t) => t.role === "system")) {
      turns.unshift({
        role: "system",
        content: options?.system ?? opts.system ?? "You are a helpful agent.",
      });
    }
    turns.push(userTurn(prompt, options));

    let lastText = "";
    let totalLatency = 0;
    let metricsAcc = emptyMetrics();

    for (let round = 0; round < maxRounds; round++) {
      const askOpts: AskOptions = {
        ...options,
        tools: toolsSpec,
        // Full multi-turn + tool history for this completion
        messages: [...turns],
      };

      const key = recordingKey({ agent: true, messages: turns, round });
      const recorder = getActiveRecorder();

      const response = await provider.ask(prompt, askOpts);
      totalLatency += response.latencyMs;
      metricsAcc = {
        latencyMs: metricsAcc.latencyMs + response.metrics.latencyMs,
        promptTokens: metricsAcc.promptTokens + response.metrics.promptTokens,
        completionTokens:
          metricsAcc.completionTokens + response.metrics.completionTokens,
        totalTokens: metricsAcc.totalTokens + response.metrics.totalTokens,
        costUsd: metricsAcc.costUsd + response.metrics.costUsd,
        judgeCostUsd: metricsAcc.judgeCostUsd + response.metrics.judgeCostUsd,
      };
      lastText = response.text;

      const roundCalls: ToolCall[] = response.toolCalls.map((call, i) => ({
        ...call,
        id: call.id ?? `call_${round}_${i}_${call.name}`,
      }));

      turns.push({
        role: "assistant",
        content: response.text,
        toolCalls: roundCalls.length ? roundCalls : undefined,
        latencyMs: response.latencyMs,
      });

      if (!roundCalls.length) {
        recorder?.put(key, { prompt, round }, { text: lastText, toolCalls: allToolCalls });
        break;
      }

      for (const call of roundCalls) {
        const tool = opts.tools.find((t) => t.name === call.name);
        let result: unknown = { error: `unknown tool ${call.name}` };
        if (tool) {
          try {
            result = await tool.execute(call.arguments);
          } catch (e) {
            result = { error: String(e) };
          }
        }
        const captured: ToolCall = { ...call, result };
        allToolCalls.push(captured);
        turns.push({
          role: "tool",
          content: JSON.stringify(result),
          toolCalls: [captured],
        });
      }
      recorder?.put(key, { prompt, round }, { text: lastText, toolCalls: allToolCalls });
    }

    return {
      text: lastText,
      latencyMs: totalLatency,
      toolCalls: allToolCalls,
      turns,
      metrics: {
        ...metricsAcc,
        latencyMs: totalLatency,
      },
    };
  }

  function startConversation(options?: AskOptions): ConversationHandle {
    const turns: ConversationTurn[] = [
      {
        role: "system",
        content: options?.system ?? opts.system ?? "You are a helpful agent.",
      },
    ];
    return {
      async ask(prompt, askOpts) {
        const response = await runAgent(prompt, askOpts ?? options, turns);
        turns.length = 0;
        turns.push(...response.turns);
        return response;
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
          last = await runAgent(userMsg, options, turns);
          turns.length = 0;
          turns.push(...last.turns);
        }
        return last;
      },
      getTurns: () => [...turns],
    };
  }

  return {
    name: opts.name ?? "agent",
    kind: "agent",
    ask: (p, o) => runAgent(p, o),
    startConversation,
  };
}
