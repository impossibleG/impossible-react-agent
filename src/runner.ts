import { randomUUID } from "node:crypto";
import { AIMessageChunk, BaseMessage } from "@langchain/core/messages";
import type { AgentConfig } from "./config.js";
import { AgentTimeoutError } from "./errors.js";
import { finalMessageText, messageText } from "./messages.js";
import type { ImpossibleAgent } from "./agent.js";

export type RunOptions = { threadId?: string; signal?: AbortSignal };
export type RunResult = { text: string; messages: BaseMessage[]; threadId: string };
export type StreamChunk =
  | { type: "text"; text: string }
  | { type: "tool_start"; id: string; name: string; input: unknown }
  | { type: "tool_end"; id: string; name: string; output: string }
  | { type: "tool_error"; id: string; name: string; error: string }
  | { type: "done"; threadId: string };

type StreamEvent = { event: string; name: string; run_id: string; data: Record<string, unknown> };

function toolOutputText(output: unknown): string {
  if (output instanceof BaseMessage) return messageText(output);
  if (typeof output === "string") return output;
  if (output === undefined) return "";
  return JSON.stringify(output);
}

// Tool errors arrive with a stack trace appended; clients only need the message.
function toolErrorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.split("\n")[0] ?? text;
}

/** Translate one LangGraph stream event into the chunk a client sees, if it carries one. */
export function toStreamChunk(event: StreamEvent): StreamChunk | undefined {
  switch (event.event) {
    case "on_chat_model_stream": {
      const chunk = event.data.chunk;
      if (!(chunk instanceof AIMessageChunk)) return undefined;
      const text = messageText(chunk);
      return text ? { type: "text", text } : undefined;
    }
    case "on_tool_start":
      return { type: "tool_start", id: event.run_id, name: event.name, input: event.data.input };
    case "on_tool_end":
      return {
        type: "tool_end",
        id: event.run_id,
        name: event.name,
        output: toolOutputText(event.data.output),
      };
    case "on_tool_error":
      return {
        type: "tool_error",
        id: event.run_id,
        name: event.name,
        error: toolErrorText(event.data.error),
      };
    default:
      return undefined;
  }
}

export async function runAgent(
  agent: ImpossibleAgent,
  config: Pick<AgentConfig, "maxSteps" | "timeoutMs">,
  input: string,
  options: RunOptions = {},
): Promise<RunResult> {
  if (!input.trim()) throw new Error("Input must not be empty");
  const threadId = options.threadId ?? randomUUID();
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => {
    timeoutController.abort();
  }, config.timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const result = await agent.invoke(
      { messages: [{ role: "user", content: input }] },
      { configurable: { thread_id: threadId }, recursionLimit: config.maxSteps, signal },
    );
    return { text: finalMessageText(result.messages), messages: result.messages, threadId };
  } catch (error) {
    if (timeoutController.signal.aborted && !options.signal?.aborted) {
      throw new AgentTimeoutError(config.timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function* streamAgent(
  agent: ImpossibleAgent,
  config: Pick<AgentConfig, "maxSteps" | "timeoutMs">,
  input: string,
  options: RunOptions = {},
): AsyncGenerator<StreamChunk> {
  if (!input.trim()) throw new Error("Input must not be empty");
  const threadId = options.threadId ?? randomUUID();
  const timeoutController = new AbortController();
  const timeout = setTimeout(() => {
    timeoutController.abort();
  }, config.timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeoutController.signal])
    : timeoutController.signal;

  try {
    const events = agent.streamEvents(
      { messages: [{ role: "user", content: input }] },
      {
        version: "v2",
        configurable: { thread_id: threadId },
        recursionLimit: config.maxSteps,
        signal,
      },
    );
    for await (const event of events) {
      const chunk = toStreamChunk(event);
      if (chunk) yield chunk;
    }
    yield { type: "done", threadId };
  } catch (error) {
    if (timeoutController.signal.aborted && !options.signal?.aborted) {
      throw new AgentTimeoutError(config.timeoutMs);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
