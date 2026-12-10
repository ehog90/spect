export type BackoffOptions = {
  initialMs?: number;
  maxMs?: number;
  factor?: number;
  /** Fraction of the delay that is randomised, so replicas do not retry in lockstep. */
  jitter?: number;
};

/** Exponential backoff with jitter. `next()` grows the delay, `reset()` starts over after a success. */
export class Backoff {
  private attempt = 0;
  private readonly initialMs: number;
  private readonly maxMs: number;
  private readonly factor: number;
  private readonly jitter: number;

  constructor({
    initialMs = 1_000,
    maxMs = 30_000,
    factor = 2,
    jitter = 0.2,
  }: BackoffOptions = {}) {
    this.initialMs = initialMs;
    this.maxMs = maxMs;
    this.factor = factor;
    this.jitter = jitter;
  }

  public next(): number {
    const base = Math.min(
      this.initialMs * this.factor ** this.attempt,
      this.maxMs,
    );
    this.attempt++;
    const spread = base * this.jitter;
    return Math.round(base - spread + Math.random() * spread * 2);
  }

  public reset(): void {
    this.attempt = 0;
  }
}

/** Resolves after `ms`, or as soon as `signal` aborts (it never rejects). */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
  });
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
