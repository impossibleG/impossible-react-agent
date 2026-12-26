import { tool } from "@langchain/core/tools";
import { FakeToolCallingModel } from "langchain";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildAgent } from "../src/agent.js";
import { loadConfig } from "../src/config.js";
import { runAgent, streamAgent, type StreamChunk } from "../src/runner.js";
import { createBuiltinTools } from "../src/tools.js";

describe("ReAct agent", () => {
  it("completes a model-only turn", async () => {
    const config = loadConfig({ AGENT_TIMEOUT_MS: "5000" });
    const agent = buildAgent(config, {
      tools: createBuiltinTools(),
      model: new FakeToolCallingModel(),
    });
    const result = await runAgent(agent, config, "hello", { threadId: "test-thread" });
    expect(result.threadId).toBe("test-thread");
    expect(result.messages.length).toBeGreaterThan(1);
    expect(result.text).toBeTypeOf("string");
  });

  it("executes a tool call before answering", async () => {
    const config = loadConfig({ AGENT_TIMEOUT_MS: "5000" });
    const model = new FakeToolCallingModel({
      toolCalls: [[{ name: "word_count", args: { text: "one two three" }, id: "call-1" }], []],
    });
    const agent = buildAgent(config, { tools: createBuiltinTools(), model });
    const result = await runAgent(agent, config, "count this", { threadId: "tool-thread" });
    expect(result.messages.some((message) => message.type === "tool")).toBe(true);
  });

  it("streams each tool call, result, and failure", async () => {
    const config = loadConfig({ AGENT_TIMEOUT_MS: "5000" });
    const broken = tool(
      () => {
        throw new Error("disk unavailable");
      },
      { name: "read_disk", description: "Always fails.", schema: z.object({}) },
    );
    const model = new FakeToolCallingModel({
      toolCalls: [
        [
          { name: "word_count", args: { text: "one two three" }, id: "call-1" },
          { name: "read_disk", args: {}, id: "call-2" },
        ],
        [],
      ],
    });
    const agent = buildAgent(config, { tools: [...createBuiltinTools(), broken], model });
    const chunks: StreamChunk[] = [];
    for await (const chunk of streamAgent(agent, config, "count", { threadId: "trace" })) {
      chunks.push(chunk);
    }

    const start = chunks.find(
      (chunk) => chunk.type === "tool_start" && chunk.name === "word_count",
    );
    expect(start).toMatchObject({ input: { text: "one two three" } });
    const end = chunks.find((chunk) => chunk.type === "tool_end");
    expect(end).toMatchObject({ name: "word_count", output: '{"words":3,"characters":13}' });
    expect(end).toHaveProperty("id", start && "id" in start ? start.id : undefined);
    expect(chunks).toContainEqual(
      expect.objectContaining({ type: "tool_error", name: "read_disk", error: "disk unavailable" }),
    );
    expect(chunks.at(-1)).toEqual({ type: "done", threadId: "trace" });
  });
});
