import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { expandVariables, loadMcpTools } from "../src/mcp.js";

async function writeConfig(config: unknown): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "impossible-agent-"));
  const path = join(directory, "mcp.json");
  await writeFile(path, JSON.stringify(config));
  return path;
}

type JsonRpc = { id?: number; method: string; params?: { arguments?: { text?: string } } };

// The smallest Streamable HTTP MCP server that can list and run one tool, answering each
// request with plain JSON. It records the Authorization header of every request it sees.
function startMcpServer(): Promise<{ server: Server; url: string; authorizations: string[] }> {
  const authorizations: string[] = [];
  const server = createServer((request, response) => {
    authorizations.push(request.headers.authorization ?? "");
    if (request.method !== "POST") {
      response.writeHead(405).end();
      return;
    }
    let body = "";
    request.on("data", (chunk: Buffer) => (body += chunk.toString("utf8")));
    request.on("end", () => {
      const message = JSON.parse(body) as JsonRpc;
      if (message.id === undefined) {
        response.writeHead(202).end();
        return;
      }
      const result =
        message.method === "initialize"
          ? {
              protocolVersion: "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: "test-server", version: "1.0.0" },
            }
          : message.method === "tools/list"
            ? {
                tools: [
                  {
                    name: "shout",
                    description: "Upper-case text.",
                    inputSchema: {
                      type: "object",
                      properties: { text: { type: "string" } },
                      required: ["text"],
                    },
                  },
                ],
              }
            : {
                content: [
                  { type: "text", text: (message.params?.arguments?.text ?? "").toUpperCase() },
                ],
              };
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${String(port)}/mcp`, authorizations });
    });
  });
}

// The same server over stdio: newline-delimited JSON-RPC. Its one tool reports the environment
// variable GREETING and the directory it was started in.
const stdioServer = `
const { createInterface } = require("node:readline");
createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  if (message.id === undefined) return;
  const result =
    message.method === "initialize"
      ? { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "s", version: "1" } }
      : message.method === "tools/list"
        ? { tools: [{ name: "where", description: "Report context.", inputSchema: { type: "object", properties: {} } }] }
        : { content: [{ type: "text", text: process.env.GREETING + " from " + process.cwd() }] };
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }) + "\\n");
});
`;

describe("loadMcpTools", () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.close();
    server = undefined;
  });

  it("rejects invalid MCP configuration", async () => {
    const path = await writeConfig({ mcpServers: { bad: { args: [] } } });
    await expect(loadMcpTools(path)).rejects.toThrow();
  });

  it("rejects server URLs that are not HTTP", async () => {
    const path = await writeConfig({ mcpServers: { remote: { url: "file:///etc/passwd" } } });
    await expect(loadMcpTools(path)).rejects.toThrow();
  });

  it("loads and runs tools from a Streamable HTTP server", async () => {
    const mcp = await startMcpServer();
    server = mcp.server;
    const path = await writeConfig({
      mcpServers: {
        remote: { url: mcp.url, headers: { Authorization: "Bearer ${MCP_TEST_TOKEN}" } },
      },
    });
    const loaded = await loadMcpTools(path, { MCP_TEST_TOKEN: "local-secret" });
    try {
      expect(loaded.tools.map((tool) => tool.name)).toContain("shout");
      const shout = loaded.tools.find((tool) => tool.name === "shout");
      expect(await shout?.invoke({ text: "local models" })).toContain("LOCAL MODELS");
      expect(mcp.authorizations).not.toHaveLength(0);
      expect(new Set(mcp.authorizations)).toEqual(new Set(["Bearer local-secret"]));
    } finally {
      await loaded.close();
    }
  });

  it("starts stdio servers with expanded env values in their own working directory", async () => {
    const directory = await mkdtemp(join(tmpdir(), "impossible-agent-cwd-"));
    const path = await writeConfig({
      mcpServers: {
        local: {
          command: process.execPath,
          args: ["-e", stdioServer],
          env: { GREETING: "hello ${MCP_TEST_NAME}" },
          cwd: directory,
        },
      },
    });
    const loaded = await loadMcpTools(path, { MCP_TEST_NAME: "agent" });
    try {
      const where = loaded.tools.find((tool) => tool.name === "where");
      const output = String(await where?.invoke({}));
      expect(output).toContain("hello agent from ");
      expect(output).toContain(basename(directory));
    } finally {
      await loaded.close();
    }
  });

  it("refuses to start when a referenced variable is unset", async () => {
    const path = await writeConfig({
      mcpServers: { remote: { url: "http://127.0.0.1:9/mcp", headers: { "x-key": "${NOPE}" } } },
    });
    await expect(loadMcpTools(path, {})).rejects.toThrow("NOPE is not set");
  });
});

describe("expandVariables", () => {
  it("replaces every reference and leaves other text alone", () => {
    expect(
      expandVariables({ a: "${ONE}-${TWO}", b: "$ONE {TWO} plain" }, { ONE: "1", TWO: "2" }, "x"),
    ).toEqual({ a: "1-2", b: "$ONE {TWO} plain" });
  });
});
