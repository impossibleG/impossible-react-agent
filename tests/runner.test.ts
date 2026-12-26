import { AIMessage, AIMessageChunk, ToolMessage } from "@langchain/core/messages";
import { describe, expect, it, vi } from "vitest";
import type { ImpossibleAgent } from "../src/agent.js";
import { runAgent, toStreamChunk } from "../src/runner.js";

describe("runAgent", () => {
  it("rejects blank input", async () => {
    const agent = { invoke: vi.fn() } as unknown as ImpossibleAgent;
    await expect(runAgent(agent, { maxSteps: 3, timeoutMs: 100 }, " ")).rejects.toThrow("empty");
  });

  it("normalizes the final response", async () => {
    const invoke = vi.fn().mockResolvedValue({ messages: [new AIMessage("done")] });
    const agent = { invoke } as unknown as ImpossibleAgent;
    const result = await runAgent(agent, { maxSteps: 5, timeoutMs: 1000 }, "go", {
      threadId: "abc",
    });
    expect(result).toMatchObject({ text: "done", threadId: "abc" });
    expect(invoke).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ recursionLimit: 5 }),
    );
  });

  it("converts elapsed deadlines to AgentTimeoutError", async () => {
    const invoke = vi.fn().mockImplementation(
      (_input: unknown, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => {
            reject(new Error("aborted"));
          });
        }),
    );
    const agent = { invoke } as unknown as ImpossibleAgent;
    await expect(runAgent(agent, { maxSteps: 5, timeoutMs: 10 }, "wait")).rejects.toMatchObject({
      name: "AgentTimeoutError",
      timeoutMs: 10,
    });
  });
});

describe("toStreamChunk", () => {
  const event = (name: string, data: Record<string, unknown>) => ({
    event: name,
    name: "word_count",
    run_id: "run-1",
    data,
  });

  it("keeps model text and drops empty or foreign chunks", () => {
    expect(
      toStreamChunk(event("on_chat_model_stream", { chunk: new AIMessageChunk("hi") })),
    ).toEqual({ type: "text", text: "hi" });
    expect(toStreamChunk(event("on_chat_model_stream", { chunk: new AIMessageChunk("") }))).toBe(
      undefined,
    );
    expect(toStreamChunk(event("on_chat_model_stream", { chunk: "raw" }))).toBe(undefined);
    expect(toStreamChunk(event("on_chain_start", {}))).toBe(undefined);
  });

  it("reports tool output as text whatever shape the tool returned", () => {
    const message = new ToolMessage({ content: "3 words", tool_call_id: "call-1" });
    expect(toStreamChunk(event("on_tool_end", { output: message }))).toEqual({
      type: "tool_end",
      id: "run-1",
      name: "word_count",
      output: "3 words",
    });
    expect(toStreamChunk(event("on_tool_end", { output: "plain" }))).toMatchObject({
      output: "plain",
    });
    expect(toStreamChunk(event("on_tool_end", { output: { words: 3 } }))).toMatchObject({
      output: '{"words":3}',
    });
    expect(toStreamChunk(event("on_tool_end", {}))).toMatchObject({ output: "" });
  });

  it("strips stack traces from tool errors", () => {
    expect(
      toStreamChunk(event("on_tool_error", { error: "boom\n\nError: boom\n    at tool.js:1" })),
    ).toEqual({ type: "tool_error", id: "run-1", name: "word_count", error: "boom" });
    expect(toStreamChunk(event("on_tool_error", { error: new Error("bad input") }))).toMatchObject({
      error: "bad input",
    });
  });
});
