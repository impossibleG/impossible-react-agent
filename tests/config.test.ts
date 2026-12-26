import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig, loadEnvFile } from "../src/config.js";

async function envFile(contents: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "impossible-agent-env-"));
  const path = join(directory, ".env");
  await writeFile(path, contents);
  return path;
}

describe("loadConfig", () => {
  it("uses a local endpoint by default", () => {
    expect(loadConfig({})).toMatchObject({
      model: {
        baseUrl: "http://127.0.0.1:11434/v1",
        name: "qwen3:8b",
        apiKey: "local",
        temperature: 0,
      },
      maxSteps: 12,
      timeoutMs: 120_000,
      host: "127.0.0.1",
      port: 4141,
    });
  });

  it("accepts an MCP configuration path", () => {
    expect(loadConfig({ MCP_CONFIG_PATH: "./mcp.json" }).mcpConfigPath).toBe("./mcp.json");
  });

  it("rejects unsafe bounds", () => {
    expect(() => loadConfig({ AGENT_MAX_STEPS: "1" })).toThrow("Invalid configuration");
    expect(() => loadConfig({ AGENT_PORT: "99999" })).toThrow("Invalid configuration");
  });
});

describe("loadEnvFile", () => {
  it("feeds file settings into the configuration", async () => {
    const path = await envFile("MODEL_NAME=llama3.2\nAGENT_PORT=4999\n# comment\n");
    const environment: NodeJS.ProcessEnv = {};
    expect(loadEnvFile(path, { environment })).toBe(true);
    expect(loadConfig(environment)).toMatchObject({ model: { name: "llama3.2" }, port: 4999 });
  });

  it("keeps values that are already set in the environment", async () => {
    const path = await envFile("MODEL_NAME=from-file\nAGENT_PORT=4999\n");
    const environment: NodeJS.ProcessEnv = { MODEL_NAME: "from-shell" };
    loadEnvFile(path, { environment });
    expect(environment).toEqual({ MODEL_NAME: "from-shell", AGENT_PORT: "4999" });
  });

  it("skips a missing default file but rejects a missing required one", () => {
    const missing = join(tmpdir(), "impossible-agent-missing", ".env");
    expect(loadEnvFile(missing, { environment: {} })).toBe(false);
    expect(() => loadEnvFile(missing, { required: true, environment: {} })).toThrow(
      "Cannot read env file",
    );
  });
});
