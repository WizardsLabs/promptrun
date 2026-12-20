import { describe, it, expect, afterEach } from "vitest";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RUN_RESULT_SCHEMA_VERSION } from "@promptrun/core";
import { uploadCommand } from "./upload.js";

function fixtureRun(id = "run_upload_cli_fixture") {
  return {
    schemaVersion: RUN_RESULT_SCHEMA_VERSION,
    id,
    startedAt: "2026-12-18T20:00:00.000Z",
    finishedAt: "2026-12-18T20:00:01.000Z",
    durationMs: 1000,
    status: "passed" as const,
    suites: [
      {
        title: "Upload smoke",
        durationMs: 900,
        status: "passed" as const,
        tests: [
          {
            id: "upload-smoke-1",
            title: "fixture passes",
            suite: "Upload smoke",
            tags: ["smoke", "upload"],
            status: "passed" as const,
            durationMs: 800,
            assertions: [{ name: "toContain", passed: true }],
            metrics: {
              latencyMs: 10,
              promptTokens: 1,
              completionTokens: 1,
              totalTokens: 2,
              costUsd: 0,
              judgeCostUsd: 0,
            },
          },
        ],
      },
    ],
    summary: {
      total: 1,
      passed: 1,
      failed: 0,
      flaky: 0,
      skipped: 0,
      error: 0,
      totalCostUsd: 0,
      totalJudgeCostUsd: 0,
    },
    timeline: [],
  };
}

async function startMockCloud(): Promise<{
  server: Server;
  baseUrl: string;
  posts: Array<{ url: string; auth?: string; body: unknown }>;
}> {
  const posts: Array<{ url: string; auth?: string; body: unknown }> = [];
  const server = createServer(
    async (req: IncomingMessage, res: ServerResponse) => {
      const url = req.url ?? "";
      if (req.method === "POST" && url.startsWith("/api/v1/runs")) {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const raw = Buffer.concat(chunks).toString("utf8");
        posts.push({
          url,
          auth: req.headers.authorization,
          body: JSON.parse(raw),
        });
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id: "run_mock_cloud_1" }));
        return;
      }
      res.writeHead(404);
      res.end("not found");
    },
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("expected TCP address");
  }
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    posts,
  };
}

describe("uploadCommand", () => {
  const dirs: string[] = [];
  const servers: Server[] = [];

  afterEach(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
    for (const s of servers) s.close();
    servers.length = 0;
  });

  it("uploads a RunResult JSON file to a mock cloud endpoint", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-"));
    dirs.push(dir);
    const file = join(dir, "results.json");
    writeFileSync(file, JSON.stringify(fixtureRun()), "utf8");

    const res = await uploadCommand({
      file,
      cwd: dir,
      endpoint: mock.baseUrl,
      token: "test_token",
      uploadMode: "results-only",
      projectId: "ci-project",
    });

    expect(res.ok).toBe(true);
    expect(res.id).toBe("run_mock_cloud_1");
    expect(mock.posts).toHaveLength(1);
    expect(mock.posts[0]?.auth).toBe("Bearer test_token");
    expect(mock.posts[0]?.url).toContain("uploadMode=results-only");
    const body = mock.posts[0]?.body as {
      id: string;
      projectId: string;
      metadata?: { uploadMode?: string };
    };
    expect(body.id).toBe("run_upload_cli_fixture");
    expect(body.projectId).toBe("ci-project");
    expect(body.metadata?.uploadMode).toBe("results-only");
  });

  it("resolves a results directory via latest.json", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-dir-"));
    dirs.push(dir);
    const resultsDir = join(dir, ".promptrun/results");
    mkdirSync(resultsDir, { recursive: true });
    writeFileSync(
      join(resultsDir, "latest.json"),
      JSON.stringify(fixtureRun("run_from_latest")),
      "utf8",
    );

    const res = await uploadCommand({
      file: resultsDir,
      cwd: dir,
      endpoint: mock.baseUrl,
      token: "promptrun_dev_token",
    });

    expect(res.ok).toBe(true);
    expect(res.filePath).toBe(join(resultsDir, "latest.json"));
    const body = mock.posts[0]?.body as { id: string };
    expect(body.id).toBe("run_from_latest");
  });

  it("rejects invalid JSON schema", async () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-bad-"));
    dirs.push(dir);
    const file = join(dir, "bad.json");
    writeFileSync(file, JSON.stringify({ schemaVersion: "0.0.0" }), "utf8");

    await expect(
      uploadCommand({
        file,
        cwd: dir,
        endpoint: "http://127.0.0.1:9",
      }),
    ).rejects.toThrow(/Invalid RunResult/);
  });

  it("rejects missing path", async () => {
    await expect(
      uploadCommand({
        file: join(tmpdir(), "promptrun-missing-upload-xyz.json"),
      }),
    ).rejects.toThrow(/not found/i);
  });

  it("reads PROMPTRUN_CLOUD_TOKEN and PROMPTRUN_CLOUD_URL from .env", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-dotenv-"));
    dirs.push(dir);
    const file = join(dir, "results.json");
    writeFileSync(file, JSON.stringify(fixtureRun("run_from_dotenv")), "utf8");
    writeFileSync(
      join(dir, ".env"),
      `PROMPTRUN_CLOUD_URL=${mock.baseUrl}\nPROMPTRUN_CLOUD_TOKEN=from-dotenv\n`,
      "utf8",
    );
    const previous = {
      token: process.env.PROMPTRUN_CLOUD_TOKEN,
      legacy: process.env.NOMBRE_CLOUD_TOKEN,
      url: process.env.PROMPTRUN_CLOUD_URL,
    };
    delete process.env.PROMPTRUN_CLOUD_TOKEN;
    delete process.env.NOMBRE_CLOUD_TOKEN;
    delete process.env.PROMPTRUN_CLOUD_URL;
    try {
      const res = await uploadCommand({ file, cwd: dir });
      expect(res.ok).toBe(true);
      expect(res.endpoint).toBe(mock.baseUrl);
      expect(mock.posts[0]?.auth).toBe("Bearer from-dotenv");
    } finally {
      restoreEnv(previous);
    }
  });

  it("sends nothing without a token and defaults to PromptRun Cloud", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-notoken-"));
    dirs.push(dir);
    const file = join(dir, "results.json");
    writeFileSync(file, JSON.stringify(fixtureRun("run_no_token")), "utf8");
    const previous = {
      token: process.env.PROMPTRUN_CLOUD_TOKEN,
      legacy: process.env.NOMBRE_CLOUD_TOKEN,
      url: process.env.PROMPTRUN_CLOUD_URL,
    };
    delete process.env.PROMPTRUN_CLOUD_TOKEN;
    delete process.env.NOMBRE_CLOUD_TOKEN;
    delete process.env.PROMPTRUN_CLOUD_URL;
    try {
      const res = await uploadCommand({ file, cwd: dir });
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/No Cloud token/);
      expect(res.endpoint).toBe("https://cloud.promptrun.dev");
      expect(mock.posts).toHaveLength(0);
    } finally {
      restoreEnv(previous);
    }
  });

  it("still reads the deprecated NOMBRE_CLOUD_TOKEN", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-legacy-"));
    dirs.push(dir);
    const file = join(dir, "results.json");
    writeFileSync(file, JSON.stringify(fixtureRun("run_legacy_token")), "utf8");
    const previous = {
      token: process.env.PROMPTRUN_CLOUD_TOKEN,
      legacy: process.env.NOMBRE_CLOUD_TOKEN,
      url: process.env.PROMPTRUN_CLOUD_URL,
    };
    delete process.env.PROMPTRUN_CLOUD_TOKEN;
    process.env.NOMBRE_CLOUD_TOKEN = "legacy";
    try {
      const res = await uploadCommand({ file, cwd: dir, endpoint: mock.baseUrl });
      expect(res.ok).toBe(true);
      expect(mock.posts[0]?.auth).toBe("Bearer legacy");
    } finally {
      restoreEnv(previous);
    }
  });

  it("prefers --token over the environment and .env", async () => {
    const mock = await startMockCloud();
    servers.push(mock.server);
    const dir = mkdtempSync(join(tmpdir(), "promptrun-upload-flag-"));
    dirs.push(dir);
    const file = join(dir, "results.json");
    writeFileSync(file, JSON.stringify(fixtureRun("run_flag_wins")), "utf8");
    writeFileSync(join(dir, ".env"), "PROMPTRUN_CLOUD_TOKEN=from-dotenv\n", "utf8");
    const previous = {
      token: process.env.PROMPTRUN_CLOUD_TOKEN,
      legacy: process.env.NOMBRE_CLOUD_TOKEN,
      url: process.env.PROMPTRUN_CLOUD_URL,
    };
    process.env.PROMPTRUN_CLOUD_TOKEN = "from-shell";
    try {
      const res = await uploadCommand({
        file,
        cwd: dir,
        endpoint: mock.baseUrl,
        token: "from-flag",
      });
      expect(res.ok).toBe(true);
      expect(mock.posts[0]?.auth).toBe("Bearer from-flag");
    } finally {
      restoreEnv(previous);
    }
  });
});

function restoreEnv(previous: {
  token: string | undefined;
  legacy: string | undefined;
  url: string | undefined;
}): void {
  if (previous.token === undefined) delete process.env.PROMPTRUN_CLOUD_TOKEN;
  else process.env.PROMPTRUN_CLOUD_TOKEN = previous.token;
  if (previous.legacy === undefined) delete process.env.NOMBRE_CLOUD_TOKEN;
  else process.env.NOMBRE_CLOUD_TOKEN = previous.legacy;
  if (previous.url === undefined) delete process.env.PROMPTRUN_CLOUD_URL;
  else process.env.PROMPTRUN_CLOUD_URL = previous.url;
}
