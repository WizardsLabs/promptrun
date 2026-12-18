import {
  recordToolCall,
  recordToolResult,
} from "../engine/context.js";
import type { ToolCall } from "../types/run-result.js";
import type { AgentTool } from "./agent.js";

/** Sync or async mock tool body: `(args) => fixed`. */
export type MockToolExecute = (
  args: Record<string, unknown>,
) => unknown | Promise<unknown>;

/**
 * Either a bare execute fn or a richer def with description / JSON-schema params.
 */
export type MockToolDefinition =
  | MockToolExecute
  | {
      description?: string;
      parameters?: Record<string, unknown>;
      execute: MockToolExecute;
    };

/** Map of tool name → mock implementation. */
export type MockToolMap = Record<string, MockToolDefinition>;

export type ToolSpec = {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
};

/**
 * `AgentTool[]` plus helpers for HTTP / ask options.
 * Pass directly to `target.agent({ tools })` or `target.http({ tools })`.
 */
export interface MockTools extends Array<AgentTool> {
  /** Specs only (no execute) for AskOptions.tools / HTTP bodies. */
  readonly specs: ToolSpec[];
  /** Run mocks against captured calls; returns calls with `result` set. */
  apply(calls: ToolCall[]): Promise<ToolCall[]>;
  /** Look up one tool by name. */
  get(name: string): AgentTool | undefined;
}

/**
 * Execute local tool mocks against provider/HTTP-captured calls.
 * Unknown tools get `{ error: "unknown tool …" }`; execute throws become `{ error }`.
 */
export async function applyToolResults(
  tools: AgentTool[],
  calls: ToolCall[],
): Promise<ToolCall[]> {
  const out: ToolCall[] = [];
  for (const call of calls) {
    recordToolCall(call);
    const tool = tools.find((t) => t.name === call.name);
    let result: unknown = { error: `unknown tool ${call.name}` };
    if (tool) {
      try {
        result = await tool.execute(call.arguments ?? {});
      } catch (e) {
        result = { error: String(e) };
      }
    }
    const captured = { ...call, result };
    recordToolResult(captured);
    out.push(captured);
  }
  return out;
}

/**
 * First-class tool mocks for agent / HTTP targets — no ad-hoc `target.fn` stubs.
 *
 * @example
 * ```ts
 * const tools = mockTools({
 *   lookup_order: ({ orderId }) => ({ orderId, status: "shipped" }),
 *   create_refund: {
 *     description: "Open a refund",
 *     parameters: { type: "object", properties: { orderId: { type: "string" } } },
 *     execute: () => ({ ok: true }),
 *   },
 * });
 *
 * const agent = target.agent({ tools, mockReply: ... });
 * const api = target.http({ url, input, output, tools, mockReply: ... });
 * ```
 */
export function mockTools(defs: MockToolMap): MockTools {
  const tools: AgentTool[] = Object.entries(defs).map(([name, def]) => {
    if (typeof def === "function") {
      return {
        name,
        description: `Mock tool ${name}`,
        execute: def,
      };
    }
    return {
      name,
      description: def.description ?? `Mock tool ${name}`,
      parameters: def.parameters,
      execute: def.execute,
    };
  });

  const arr = tools as MockTools;

  Object.defineProperty(arr, "specs", {
    enumerable: false,
    configurable: true,
    get(): ToolSpec[] {
      return tools.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      }));
    },
  });

  arr.apply = (calls) => applyToolResults(tools, calls);
  arr.get = (name) => tools.find((t) => t.name === name);

  return arr;
}
