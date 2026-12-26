# HTTP API

`POST /v1/chat` accepts:

```json
{
  "input": "Your request",
  "threadId": "optional-stable-conversation-id"
}
```

The response contains the final text and the thread identifier:

```json
{
  "output": "The agent response",
  "threadId": "conversation-id"
}
```

Request bodies are limited to one megabyte and prompt text is limited to 100,000 characters. Malformed JSON and blank or invalid input return `400`, and oversized bodies return `413`. Deployments exposed beyond loopback should add authentication, authorization, rate limits, and TLS at the edge.

`POST /v1/chat/stream` accepts the same body and returns server-sent events, so a client can show the ReAct loop as it happens:

| Event        | Data                         | Sent when                                   |
| ------------ | ---------------------------- | ------------------------------------------- |
| `text`       | `{ "text" }`                 | the model streams a piece of its reply      |
| `tool_start` | `{ "id", "name", "input" }`  | the agent calls a tool with these arguments |
| `tool_end`   | `{ "id", "name", "output" }` | the tool returns; `output` is its text      |
| `tool_error` | `{ "id", "name", "error" }`  | the tool throws; the model sees the error   |
| `done`       | `{ "threadId" }`             | the run finished                            |
| `error`      | `{ "error" }`                | the run failed after streaming began        |

Every payload except `error` also repeats its `type`. `id` pairs a `tool_start` with the `tool_end` or `tool_error` that follows it, which matters when the model calls several tools in one step. Text can arrive before a tool call as well as after it, because the model may think out loud before acting.

```text
event: tool_start
data: {"type":"tool_start","id":"0193…","name":"word_count","input":{"text":"local models belong to you"}}

event: tool_end
data: {"type":"tool_end","id":"0193…","name":"word_count","output":"{\"words\":5,\"characters\":26}"}

event: text
data: {"type":"text","text":"That sentence has five words."}

event: done
data: {"type":"done","threadId":"demo"}
```

Tool inputs and outputs are sent to the client as they are. If a tool reads private data, filter these events before exposing the stream to people who should not see it.
