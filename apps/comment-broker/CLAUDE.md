# Claude Instructions for spect-comment-broker

## TypeScript

- Use `type` aliases, not `interface`, for every type declaration.
- Shared types live in `src/app/types/<purpose>.type.ts` (`theme`, `chart`, `comment`, `vote`, `user`, `forum`, `thread`, `search`, `media`, `firebase`, `live`, `backfill`, `timeline`).
- Import types with `@spect-comment-broker/types/<purpose>` (for example `@spect-user-worker/types/comment.type`), not relative paths.
- Type names have no `I` prefix.
