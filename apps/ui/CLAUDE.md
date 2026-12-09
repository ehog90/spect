# Claude Instructions for spect-ui

## TypeScript

- Use `type` aliases, not `interface`, for every type declaration.
- Shared types live in `src/app/types/<purpose>.type.ts` (`theme`, `chart`, `comment`, `vote`, `user`, `forum`, `thread`, `search`, `media`, `firebase`, `live`, `backfill`, `timeline`).
- Import types with `@app/types/<purpose>` (for example `@app/types/comment.type`), not relative paths.
- Type names have no `I` prefix.
