import type {
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import type { ConversationTurn, ToolCall } from "../types/run-result.js";
import { buildMetrics, emptyMetrics } from "../engine/metrics.js";
import { createProviderTarget, type ProviderTargetOptions } from "./provider.js";
import { getActiveRecorder, recordingKey } from "../record/index.js";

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
    if (!turns.some((t) => t.role === "system") && (options?.system || opts.system)) {
      turns.unshift({
        role: "system",
        content: options?.system ?? opts.system ?? "You are a helpful agent.",
      });
    }
    turns.push({ role: "user", content: prompt });

    let lastText = "";
    let totalLatency = 0;
    let metricsAcc = emptyMetrics();

    for (let round = 0; round < maxRounds; round++) {
      const askOpts: AskOptions = {
        ...options,
        tools: toolsSpec,
      };
      // Use provider conversation-style via a one-shot with full history encoded in prompt
      const convo = provider.startConversation({
        system: turns.find((t) => t.role === "system")?.content,
        tools: toolsSpec,
      });
      // Replay history into conversation
      for (const t of turns) {
        if (t.role === "system") continue;
        if (t.role === "user") {
          // deferred
        }
      }

      const userContent = turns
        .filter((t) => t.role !== "system")
        .map((t) => `${t.role}: ${t.content}`)
        .join("\n");

      const key = recordingKey({ agent: true, userContent, round });
      const recorder = getActiveRecorder();

      const response = await provider.ask(
        turns.filter((t) => t.role === "user").at(-1)?.content ?? prompt,
        askOpts,
      );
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
      turns.push({
        role: "assistant",
        content: response.text,
        toolCalls: response.toolCalls,
        latencyMs: response.latencyMs,
      });

      if (!response.toolCalls.length) {
        recorder?.put(key, { prompt, round }, { text: lastText, toolCalls: allToolCalls });
        break;
      }

      for (const call of response.toolCalls) {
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
    const turns: ConversationTurn[] = [];
    if (options?.system || opts.system) {
      turns.push({
        role: "system",
        content: options?.system ?? opts.system ?? "",
      });
    }
    return {
      async ask(prompt, askOpts) {
        const response = await runAgent(prompt, askOpts ?? options, turns);
        // keep growing history
        for (const t of response.turns) {
          if (!turns.includes(t)) turns.push(t);
        }
        // simpler: replace with response turns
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
