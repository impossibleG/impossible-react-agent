# Configuration

Settings come from environment variables. The CLI also reads a `.env` file from the working directory when one exists, so `cp .env.example .env` is enough to configure a local run. Pass `--dotenv <path>` to read a different file; the command fails if that file is missing. Variables already set in the shell or container take precedence over the file. The Docker image does not include `.env`, so set container variables in `compose.yaml` or with `--env`.

| Variable              | Default                     | Description                         |
| --------------------- | --------------------------- | ----------------------------------- |
| `MODEL_BASE_URL`      | `http://127.0.0.1:11434/v1` | OpenAI-compatible base URL          |
| `MODEL_NAME`          | `qwen3:8b`                  | Model identifier                    |
| `MODEL_API_KEY`       | `local`                     | API credential or local placeholder |
| `MODEL_TEMPERATURE`   | `0`                         | Sampling temperature                |
| `AGENT_SYSTEM_PROMPT` | local assistant prompt      | System instructions                 |
| `AGENT_MAX_STEPS`     | `12`                        | Graph recursion limit               |
| `AGENT_TIMEOUT_MS`    | `120000`                    | Per-run deadline                    |
| `AGENT_HOST`          | `127.0.0.1`                 | HTTP bind address                   |
| `AGENT_PORT`          | `4141`                      | HTTP port                           |
| `MCP_CONFIG_PATH`     | empty                       | Optional MCP server configuration   |
