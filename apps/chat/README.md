# spect-chat

The SPECT chat: Claude answers questions about the comment archive, looking the data up with the tools of
[`spect-mcp`](../mcp), and the answer streams to the UI. It replaces `SpectBackend.Chat` (.NET) with the same
endpoints, response JSON and stored conversations: a conversation started by either service can be continued by
the other.

The API (`POST /api/chat` with Server-Sent Events or JSON, conversations, prompts, mentions) and the response
blocks are described in [`docs/chat.md`](docs/chat.md) and the other files in [`docs/`](docs).

## Running

```sh
pnpm --filter spect-chat start:dev    # watch mode, http://localhost:5040
pnpm nx run spect-chat:build          # builds packages/entities first
pnpm --filter spect-chat test
```

It needs the MCP server (`MCP_URL`), MongoDB for the conversations and a Claude credential. In Compose it is
`spect-chat` (two replicas, host ports 5040–5041), built from `docker/nest.Dockerfile` with `APP=chat`.
`GET /health/ready` answers `"ready"`.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5040` | HTTP port. Without it the service listens on localhost only; with it on all interfaces. |
| `HOST` | – | Overrides the listening address. |
| `MONGO_HOST`, `MONGO_PORT` | `localhost`, `27017` | MongoDB: `chat-conversations` and `chat-conversation-turns` (indexes created by this service). |
| `MCP_URL` | `http://localhost:5030/mcp` | The SPECT MCP server. |
| `SPECT_API_URL` | `http://localhost:5003` | Spect API, for the users and comments shown with the answer. |
| `ANTHROPIC_API_KEY` | – | Claude API key. |
| `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN` | `https://api.anthropic.com` | A gateway instead (bearer token); the API key wins when both are set. |
| `CHAT_MODEL` | `claude-haiku-5-5` | Model ID. |
| `CHAT_PLACE_MODEL` | `CHAT_MODEL` | Model that finds the places in comments (`locate_places`). |
| `CHAT_MAX_TOKENS` | `64000` | Output token limit of one model call, thinking included. |
| `CHAT_EFFORT` | `medium` | `low`, `medium`, `high`, `xhigh` or `max`. |
| `CHAT_SYSTEM_PROMPT`, `CHAT_SYSTEM_PROMPT_FILE` | `system-prompt.md` of the app | The chat instructions, as text or a file. Compose mounts [`system-prompt.md`](system-prompt.md), so a restart applies an edit. |
| `CHAT_SERVER_FALLBACK` | `true` | Server-side refusal fallback (beta); always off for Claude Haiku. |

## Layout

Each feature is a module under `src/modules/`, with its files in purpose folders next to the module file
(`controllers/`, `services/`, `dto/`, `models/`, `types/`, `tools/`, `utils/`, `config/`, `providers/`).

```
src/
├── app.module.ts           MongoDB connection, the chat module, the error filter
├── common/                 the empty-body error filter (filters/), .NET-compatible JSON, input readers (utils/)
└── modules/
    ├── chat/               the endpoints (controllers/), the turn loop (services/), local tools, messages
    ├── claude/             the Claude client (providers/) and the CHAT_* settings (config/)
    ├── conversations/      MongoDB repository service, in-memory store, summaries
    ├── mcp/                MCP client of spect-mcp
    └── responses/          response blocks (dto/), entity loading and the place locator (services/)
```

The stored Claude messages are kept as the JSON string the .NET service wrote (thinking signatures and the prompt
cache depend on the exact bytes), and the response JSON is written with the same escaping and date format, so
the UI sees no difference.
