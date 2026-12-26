# Troubleshooting

## The model answers but never calls a tool

Confirm the local model supports tool calling and that its OpenAI-compatible endpoint returns tool calls in the expected response field.

## The model endpoint cannot be reached from Docker

The Compose file uses `host.docker.internal`. Linux installations may need the included host-gateway mapping or a runtime on the same Compose network.

## MCP tools are missing

Validate `MCP_CONFIG_PATH`, run each configured command directly, and use absolute paths or `cwd` where the host process has a different working directory. For an HTTP server, confirm the URL includes its endpoint path (often `/mcp`) and that the server is running before the agent starts. From inside Docker, `127.0.0.1` is the container itself, so use `host.docker.internal` to reach a server on the host.
