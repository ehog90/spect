# Changelog

## 1.0.0

- First release: the NestJS (`@nestjs/mcp`) replacement of `SpectBackend.Mcp`, with the same 43 tools, the prompts
  `forum`, `user`, `last_active_users` and `last_active_threads`, the resource templates `spect://forums/{forumId}`
  and `spect://users/{userId}`, and the same server instructions, results and error behaviour.
- Resource template completion (`completion/complete`) is no longer offered; `search_users` and `search_forums`
  find the IDs.
