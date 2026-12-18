import {
  createHttpTarget,
  type HttpTargetOptions,
  type HttpMappedOutput,
} from "./http.js";
import {
  createFnTarget,
  type FnTargetOptions,
  type FnHandlerResult,
} from "./fn.js";
import { createProviderTarget, type ProviderTargetOptions } from "./provider.js";
import {
  createAgentTarget,
  type AgentTargetOptions,
  type AgentTool,
} from "./agent.js";
import type { TargetHandle } from "../types/target.js";

export type {
  HttpTargetOptions,
  HttpMappedOutput,
  FnTargetOptions,
  FnHandlerResult,
  ProviderTargetOptions,
  AgentTargetOptions,
  AgentTool,
};
export {
  consumeTextStream,
  defaultExtractDelta,
  inferStreamFormat,
  synthesizeStreamChunks,
  type StreamFormat,
  type ConsumeStreamOptions,
  type ConsumedStream,
} from "./stream.js";
export {
  mockTools,
  applyToolResults,
  type MockToolExecute,
  type MockToolDefinition,
  type MockToolMap,
  type MockTools,
  type ToolSpec,
} from "./mock-tools.js";

export const target = {
  http(opts: HttpTargetOptions): TargetHandle {
    return createHttpTarget(opts);
  },
  fn(opts: FnTargetOptions): TargetHandle {
    return createFnTarget(opts);
  },
  provider(opts?: ProviderTargetOptions): TargetHandle {
    return createProviderTarget(opts);
  },
  agent(opts: AgentTargetOptions): TargetHandle {
    return createAgentTarget(opts);
  },
};

export {
  createHttpTarget,
  createFnTarget,
  createProviderTarget,
  createAgentTarget,
};
