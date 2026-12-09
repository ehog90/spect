# CLAUDE.md

Monorepo; see README.md for the layout. Each app has its own CLAUDE.md where it needs one.

- Package manager is pnpm (never npm/yarn); add a dependency with `pnpm --filter <project> add <pkg>`.
  Every import must be a declared dependency of its own package (pnpm does not hoist).
- Run tasks through Nx: `pnpm nx run <project>:<target>`, `pnpm nx affected -t lint test build`.
- .NET needs `dotnet restore apps/backend/SpectBackend.sln` before `nx build` (the Nx targets use `--no-restore`).
- Secrets only in `.env` (gitignored), never as defaults in `compose.yaml` or scripts.
- Commit and push to main directly.
