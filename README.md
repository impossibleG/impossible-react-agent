<p align="center">
  <img src="docs/assets/impossible-react-agent-header.png" alt="Impossible G — ReAct Agent" width="860">
</p>

# Impossible ReAct Agent

A TypeScript template for an agent that reasons, calls local or MCP tools, observes their results, and continues until it can answer. It defaults to a local OpenAI-compatible model endpoint and also accepts any compatible hosted endpoint you configure.

ReAct means **Reasoning and Acting**. This repository is an agent runtime, not a React user interface.

<p align="center">
  <img src="docs/assets/impossible-react-agent-scene.png" alt="A reasoning, action, observation, and continuation loop" width="100%">
</p>

## Included

- current LangChain `createAgent` runtime backed by LangGraph
- local OpenAI-compatible model configuration
- built-in example tools and optional MCP tool discovery over stdio or Streamable HTTP
- conversation threads with in-memory checkpointing
- step limits, request deadlines, cancellation, and graceful shutdown
- CLI, terminal JSON, and server-sent event HTTP entry points
- strict TypeScript, protocol-independent tests, integration tests, and coverage gates
- Docker, Compose, CI, security scanning, and release automation
- complete documentation and Impossible G repository artwork

## Start locally

Use any server that exposes an OpenAI-compatible chat-completions API. The defaults expect Ollama on `http://127.0.0.1:11434/v1` with `qwen3:8b`.

```bash
npm install
cp .env.example .env
npm run build
npm start -- --input "Count the words in: local models belong to you"
```

On PowerShell:

```powershell
Copy-Item .env.example .env
npm run build
npm start -- --input "What time is it?"
```

## HTTP API

```bash
npm start -- --serve
```

```bash
curl http://127.0.0.1:4141/v1/chat \
  -H "content-type: application/json" \
  -d '{"input":"Count the words in this sentence","threadId":"demo"}'
```

Health and readiness routes are available at `/healthz` and `/readyz`.
For incremental model output, send the same request body to `/v1/chat/stream` and consume the server-sent events.

## Add MCP tools

Create a configuration file. A server is either a command the agent starts and talks to over stdio, or a running server it reaches by URL over Streamable HTTP:

```json
{
  "mcpServers": {
    "local-tools": {
      "command": "node",
      "args": ["../impossible-mcp/dist/cli.js"]
    },
    "shared-tools": {
      "url": "http://127.0.0.1:3333/mcp",
      "headers": { "Authorization": "Bearer ${SHARED_TOOLS_TOKEN}" }
    }
  }
}
```

Set `MCP_CONFIG_PATH` to its path. Tools from every configured server become available beside the built-in examples. `${NAME}` in `headers` and `env` reads the environment variable `NAME`, so tokens stay out of the file. See [Tools and MCP](docs/tools-and-mcp.md) for every field.

## Commands

| Command                        | Purpose                                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| `npm run dev -- --input "..."` | Run one prompt with source files                                       |
| `npm run dev -- --serve`       | Start the development HTTP API                                         |
| `npm run build`                | Compile the production package                                         |
| `npm test`                     | Run tests once                                                         |
| `npm run test:coverage`        | Run tests and enforce coverage gates                                   |
| `npm run verify`               | Run the privacy check, formatting, linting, types, coverage, and build |

## Documentation

- [Architecture](docs/architecture.md)
- [Models](docs/models.md)
- [Tools and MCP](docs/tools-and-mcp.md)
- [HTTP API](docs/http-api.md)
- [Configuration](docs/configuration.md)
- [Operations](docs/operations.md)
- [Testing](docs/testing.md)

## License

[MIT](LICENSE)
