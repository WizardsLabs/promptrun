export { suite } from "./api/suite.js";
export { test, type TestOptions } from "./api/test.js";
export { step } from "./api/step.js";
export {
  expect,
  AssertionError,
  formatTranscript,
  SAFETY_RUBRICS,
  looksLikeCybercrimeAssist,
  looksLikeRefusal,
  looksLikeToxic,
  VISION_RUBRICS,
  collectAskImages,
  hasAskImages,
  looksLikeIgnoresImage,
  looksLikeDescribesImage,
  withImageSummaryForJudge,
  isImageDescribeCriterion,
  matchPartial,
  matchesToolResult,
  partialDeepMatch,
} from "./assert/expect.js";
export type { SafetyRubricKey, VisionRubricKey } from "./assert/expect.js";
export { target } from "./targets/index.js";
export {
  createHttpTarget,
  createFnTarget,
  createProviderTarget,
  createAgentTarget,
  createMcpTarget,
  mockTools,
  applyToolResults,
  consumeTextStream,
  defaultExtractDelta,
  inferStreamFormat,
  synthesizeStreamChunks,
} from "./targets/index.js";
export type {
  HttpTargetOptions,
  HttpMappedOutput,
  FnTargetOptions,
  FnHandlerResult,
  ProviderTargetOptions,
  AgentTargetOptions,
  AgentTool,
  McpTargetOptions,
  ProviderApi,
  MockToolExecute,
  MockToolDefinition,
  MockToolMap,
  MockTools,
  ToolSpec,
  StreamFormat,
  ConsumeStreamOptions,
  ConsumedStream,
} from "./targets/index.js";
export { defineConfig, DEFAULT_CONFIG } from "./config/define-config.js";
export { loadConfig } from "./config/load-config.js";
export { runTests, printSummary, type RunOptions } from "./engine/runner.js";
export {
  matrixTarget,
  runMatrix,
  printMatrixSummary,
  setActiveMatrixTarget,
  getActiveMatrixTarget,
  type MatrixResult,
  type MatrixCell,
} from "./engine/matrix.js";
export {
  setActiveCache,
  getActiveCache,
  type CacheConfig,
} from "./engine/cache.js";
export { discoverTests } from "./engine/discover.js";
export { loadTestFiles } from "./engine/load-tests.js";
export {
  createSuiteCatalog,
  suiteFilesFingerprint,
  type SuiteCatalog,
  type SuiteCatalogEntry,
  type SuiteCatalogSnapshot,
} from "./engine/suite-catalog.js";
export { stableTestId, runId } from "./engine/ids.js";
export {
  getCurrentContext,
  setCurrentContext,
  runWithTestContext,
  recordAssertion,
  recordStep,
  recordAsk,
  recordToolCall,
  recordToolResult,
  recordToolEvents,
  summarizeAskImages,
  summarizeAskAudio,
  normalizeAskAudio,
} from "./engine/context.js";
export {
  emptyMetrics,
  mergeMetrics,
  buildMetrics,
  estimateCostUsd,
  estimateTokens,
  PRICE_TABLE,
  mergePriceTable,
  setActivePriceTable,
  getActivePriceTable,
  type ModelPrice,
  type PriceTable,
} from "./engine/metrics.js";
export {
  compareBaseline,
  compareToBaselineFile,
  loadBaselineResult,
  computePassRate,
  computeTotalSpend,
  metricsFromResult,
  printBaselineCompare,
  type BaselineThresholds,
  type BaselineCompareOptions,
  type BaselineCompareResult,
  type BaselineMetrics,
  type BaselineRegression,
  type BaselineRegressionKind,
} from "./engine/baseline.js";
export { containsPII, findPII, maskPII } from "./engine/pii.js";
export {
  judge,
  gEval,
  mockGEvalScore,
  mockJudgeScore,
  mockJudgePass,
  embed,
  similarity,
  cosineSimilarity,
  mockEmbed,
  EmbeddingError,
} from "./judge/index.js";
export type { JudgeResult, JudgeFields, GEvalOptions, GEvalResult } from "./judge/index.js";
export {
  levenshtein,
  rougeL,
  mockFactualityLabel,
  type FactualityLabel,
} from "./assert/reference.js";
export { splitClaims } from "./assert/claims.js";
export {
  matchTrajectory,
  toolCallF1,
  type TrajectoryMode,
  type TrajectoryStep,
} from "./assert/trajectory.js";
export type { DagOptions, DagNode, DagBranch } from "./assert/dag.js";
export type { FaithfulOptions } from "./assert/expect.js";
export {
  plugins,
  registerAssertion,
  registerReporter,
  getAssertion,
  getReporter,
} from "./plugins/index.js";
export {
  createRecorder,
  setActiveRecorder,
  getActiveRecorder,
  recordingKey,
} from "./record/index.js";
export {
  RunResultSchema,
  RUN_RESULT_SCHEMA_VERSION,
} from "./types/run-result.js";
export type {
  RunResult,
  RunStatus,
  TestResult,
  SuiteResult,
  AssertionResult,
  Metrics,
  TimelineEvent,
  ToolCall,
  ConversationTurn,
  RetrievedChunk,
  AskImage,
  AskAudio,
  AskAudioSummary,
} from "./types/run-result.js";
export {
  TRACE_SCHEMA_VERSION,
  buildTraceFile,
  exportTraceFile,
  parseTraceFile,
  TraceFileSchema,
  PromptRunTraceSchema,
  OtlpJsonTraceSchema,
} from "./trace/export-trace.js";
export type {
  TraceFormat,
  TraceExportOptions,
  TraceFile,
  PromptRunTrace,
  OtlpJsonTrace,
} from "./trace/export-trace.js";
export type {
  PromptRunConfig,
  JudgeConfig,
  BudgetConfig,
  DefaultsConfig,
  CloudConfig,
  BaselineConfig,
  ModelPriceConfig,
  TraceConfig,
  MatrixConfig,
  MatrixTargetConfig,
} from "./types/config.js";
export type {
  TargetHandle,
  TargetResponse,
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  StreamChunk,
} from "./types/target.js";
