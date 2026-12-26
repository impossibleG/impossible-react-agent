import { readFile } from "node:fs/promises";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import type { StructuredTool } from "@langchain/core/tools";
import { z } from "zod";

const stringMap = z.record(z.string(), z.string());

// A local server the agent starts and talks to over stdin and stdout.
const stdioServerSchema = z.object({
  transport: z.literal("stdio").optional(),
  type: z.literal("stdio").optional(),
  command: z.string().min(1),
  args: z.array(z.string()).default([]),
  env: stringMap.optional(),
  cwd: z.string().min(1).optional(),
});

// A running server reached by URL: Streamable HTTP, or the older SSE transport.
const httpServerSchema = z.object({
  transport: z.enum(["http", "sse"]).optional(),
  type: z.enum(["http", "sse"]).optional(),
  url: z.url({ protocol: /^https?$/u }),
  headers: stringMap.optional(),
});

const configSchema = z.object({
  mcpServers: z.record(z.string(), z.union([stdioServerSchema, httpServerSchema])),
});

export type McpServerConfig = z.infer<typeof configSchema>["mcpServers"][string];
export type McpTools = { tools: StructuredTool[]; close: () => Promise<void> };

/**
 * Replace `${NAME}` with the environment variable NAME, so tokens and keys can stay out of the
 * configuration file. A reference to an unset variable is an error rather than an empty string.
 */
export function expandVariables(
  values: Record<string, string>,
  environment: NodeJS.ProcessEnv,
  where: string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/gu, (_match, name: string) => {
        const resolved = environment[name];
        if (resolved === undefined) {
          throw new Error(`MCP server ${where} uses \${${name}} but ${name} is not set`);
        }
        return resolved;
      }),
    ]),
  );
}

function toConnection(name: string, server: McpServerConfig, environment: NodeJS.ProcessEnv) {
  if ("url" in server) {
    const transport = server.transport ?? server.type ?? "http";
    return {
      transport,
      url: server.url,
      ...(server.headers ? { headers: expandVariables(server.headers, environment, name) } : {}),
    };
  }
  return {
    transport: "stdio" as const,
    command: server.command,
    args: server.args,
    ...(server.env ? { env: expandVariables(server.env, environment, name) } : {}),
    ...(server.cwd ? { cwd: server.cwd } : {}),
  };
}

export async function loadMcpTools(
  path: string,
  environment: NodeJS.ProcessEnv = process.env,
): Promise<McpTools> {
  const file = await readFile(path, "utf8");
  const parsed = configSchema.parse(JSON.parse(file));
  const mcpServers = Object.fromEntries(
    Object.entries(parsed.mcpServers).map(([name, server]) => [
      name,
      toConnection(name, server, environment),
    ]),
  );
  const client = new MultiServerMCPClient({ mcpServers });
  try {
    const tools = await client.getTools();
    return { tools, close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}
