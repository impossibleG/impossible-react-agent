# Tools and MCP

Built-in tools live in `src/tools.ts`. Each tool has a stable name, a useful description, a Zod input schema, and a focused implementation.

MCP tools are loaded from the JSON file named by `MCP_CONFIG_PATH`, in the `mcpServers` shape that common desktop MCP clients use. Each entry is one of two kinds.

A **stdio server** is a command the agent starts as a child process and stops on shutdown:

| Field     | Required | Meaning                                                        |
| --------- | -------- | -------------------------------------------------------------- |
| `command` | yes      | Executable to start                                            |
| `args`    | no       | Arguments, default none                                        |
| `env`     | no       | Extra environment variables for the process                    |
| `cwd`     | no       | Working directory; relative paths otherwise follow the agent's |

An **HTTP server** is already running and is reached by URL, such as the [Impossible MCP template](https://github.com/impossibleG/impossible-mcp) started with `MCP_TRANSPORT=http`:

| Field       | Required | Meaning                                                             |
| ----------- | -------- | ------------------------------------------------------------------- |
| `url`       | yes      | `http` or `https` endpoint, for example `http://127.0.0.1:3333/mcp` |
| `headers`   | no       | Headers sent with every request, such as `Authorization`            |
| `transport` | no       | `http` (Streamable HTTP, the default) or `sse` for older servers    |

`type` is accepted in place of `transport`, as some clients write it. In `headers` and `env` values, `${NAME}` is replaced with the environment variable `NAME`; the agent refuses to start if `NAME` is unset, rather than sending an empty credential. If any configured server cannot be reached at startup, the agent stops with an error instead of running with a partial tool set.

```json
{
  "mcpServers": {
    "files": { "command": "node", "args": ["dist/cli.js"], "cwd": "../impossible-mcp" },
    "search": {
      "url": "https://tools.example.com/mcp",
      "headers": { "Authorization": "Bearer ${SEARCH_TOKEN}" }
    }
  }
}
```

Tool output is untrusted data. Validate values before performing privileged actions, use absolute allowlists for filesystem or network access, and keep approval gates around destructive operations.
