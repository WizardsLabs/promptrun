import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type {
  AskOptions,
  ConversationHandle,
  TargetHandle,
  TargetResponse,
} from "../types/target.js";
import { createAgentTarget } from "./agent.js";
import type { AgentTool } from "./agent.js";
import type { ProviderApi } from "./provider-apis.js";

export interface McpTargetOptions {
  name?: string;
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  system?: string;
  model?: {
    provider?: ProviderApi;
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  };
  mockReply?: import("./provider.js").ProviderTargetOptions["mockReply"];
  maxToolRounds?: number;
}

interface JsonRpc {
  jsonrpc?: string;
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { message?: string };
}

function encode(message: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  return Buffer.concat([
    Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8"),
    body,
  ]);
}

class McpStdioClient {
  private buf = Buffer.alloc(0);
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (err: Error) => void }
  >();

  constructor(private child: ChildProcessWithoutNullStreams) {
    child.stdout.on("data", (chunk: Buffer) => this.onData(chunk));
    child.on("error", (err) => this.failAll(err));
    child.on("exit", () => this.failAll(new Error("MCP server exited")));
  }

  private failAll(err: Error): void {
    for (const waiter of this.pending.values()) waiter.reject(err);
    this.pending.clear();
  }

  private onData(chunk: Buffer): void {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.tryRead()) {
      /* drain */
    }
  }

  private tryRead(): boolean {
    const headerEnd = this.buf.indexOf("\r\n\r\n");
    if (headerEnd === -1) {
      const nl = this.buf.indexOf("\n");
      if (nl === -1) return false;
      const line = this.buf.subarray(0, nl).toString("utf8").trim();
      this.buf = this.buf.subarray(nl + 1);
      if (line.startsWith("{")) this.dispatch(line);
      return true;
    }
    const header = this.buf.subarray(0, headerEnd).toString("utf8");
    const match = /Content-Length:\s*(\d+)/i.exec(header);
    if (!match) {
      this.buf = this.buf.subarray(headerEnd + 4);
      return true;
    }
    const length = Number(match[1]);
    const start = headerEnd + 4;
    if (this.buf.length < start + length) return false;
    const body = this.buf.subarray(start, start + length).toString("utf8");
    this.buf = this.buf.subarray(start + length);
    this.dispatch(body);
    return true;
  }

  private dispatch(raw: string): void {
    let msg: JsonRpc;
    try {
      msg = JSON.parse(raw) as JsonRpc;
    } catch {
      return;
    }
    if (typeof msg.id !== "number") return;
    const waiter = this.pending.get(msg.id);
    if (!waiter) return;
    this.pending.delete(msg.id);
    if (msg.error) waiter.reject(new Error(msg.error.message ?? "MCP error"));
    else waiter.resolve(msg.result);
  }

  request(method: string, params?: unknown): Promise<unknown> {
    const id = this.nextId++;
    const payload = encode({ jsonrpc: "2.0", id, method, params });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP ${method} timed out`));
      }, 10_000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.child.stdin.write(payload);
    });
  }

  notify(method: string, params?: unknown): void {
    this.child.stdin.write(encode({ jsonrpc: "2.0", method, params }));
  }
}

async function withMcp<T>(
  opts: McpTargetOptions,
  fn: (client: McpStdioClient) => Promise<T>,
): Promise<T> {
  const child = spawn(opts.command, opts.args ?? [], {
    cwd: opts.cwd,
    env: { ...process.env, ...opts.env },
    stdio: ["pipe", "pipe", "pipe"],
  });
  const client = new McpStdioClient(child);
  try {
    await client.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "promptrun", version: "1.2.0" },
    });
    client.notify("notifications/initialized");
    return await fn(client);
  } finally {
    child.kill();
  }
}

async function listTools(client: McpStdioClient): Promise<AgentTool[]> {
  const result = (await client.request("tools/list")) as {
    tools?: Array<{
      name: string;
      description?: string;
      inputSchema?: Record<string, unknown>;
    }>;
  };
  return (result.tools ?? []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
    execute: async (args) => {
      const called = (await client.request("tools/call", {
        name: tool.name,
        arguments: args,
      })) as { content?: Array<{ text?: string }>; isError?: boolean };
      const text = (called.content ?? []).map((part) => part.text ?? "").join("");
      try {
        return JSON.parse(text) as unknown;
      } catch {
        return text;
      }
    },
  }));
}

/**
 * MCP agent target. Spawns the server over stdio, lists tools, and runs the
 * same local tool loop as `target.agent`. Offline suites pass `mockReply`.
 */
export function createMcpTarget(opts: McpTargetOptions): TargetHandle {
  const name = opts.name ?? "mcp";

  async function run(
    prompt: string,
    options?: AskOptions,
  ): Promise<TargetResponse> {
    return withMcp(opts, async (client) => {
      const tools = await listTools(client);
      const agent = createAgentTarget({
        name,
        api: opts.model?.provider ?? "openai",
        model: opts.model?.model,
        apiKey: opts.model?.apiKey,
        baseUrl: opts.model?.baseUrl,
        system: opts.system,
        mockReply: opts.mockReply as never,
        tools,
        maxToolRounds: opts.maxToolRounds,
      });
      const response = await agent.ask(prompt, options);
      return response;
    });
  }

  return {
    name,
    kind: "mcp",
    ask: (prompt, options) => run(prompt, options),
    startConversation(options?: AskOptions): ConversationHandle {
      return {
        ask: (prompt, askOpts) => run(prompt, askOpts ?? options),
        simulateUser: async (sim) => {
          const maxTurns = sim.maxTurns ?? 4;
          let last: TargetResponse | undefined;
          for (let i = 0; i < maxTurns; i++) {
            const userMsg =
              i === 0
                ? `[persona=${sim.persona ?? "user"}] Goal: ${sim.goal}`
                : `Continue toward: ${sim.goal}`;
            last = await run(userMsg, options);
          }
          return last!;
        },
        getTurns: () => [],
      };
    },
  };
}
