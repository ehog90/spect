import { createServer } from 'node:http';

import { createSocket, simulate } from './live.ts';
import { handle } from './routes.ts';

const port = Number(process.env.MOCK_PORT ?? 4300);
/** Milliseconds between two simulated live events; 0 turns them off. */
const tickMs = Number(process.env.MOCK_TICK_MS ?? 15_000);

const server = createServer((req, res) => void handle(req, res));
const io = createSocket(server);
if (tickMs > 0) {
  setInterval(() => simulate(io), tickMs);
}
server.listen(port, () => console.log(`SPECT mock server on http://localhost:${port}`));
