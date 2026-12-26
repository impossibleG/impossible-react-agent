#!/usr/bin/env sh
# Watch the ReAct loop: tool_start, tool_end, and text events arrive as the agent works.
curl --no-buffer --fail-with-body http://127.0.0.1:4141/v1/chat/stream \
  --header 'content-type: application/json' \
  --data '{"input":"Count the words in: local models belong to you","threadId":"stream-example"}'
