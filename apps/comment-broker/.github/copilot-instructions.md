# Project conventions

- Use emoji in log messages (e.g. `🚀` start, `✅` success, `⚠️` warning, `❌` error, `📥` data received).
- Use TypeScript `type` aliases, not `interface`. Convert existing interfaces to types when touching them.
- Kafka is the only integration surface for other SPECT services; do not expose data via Redis.
